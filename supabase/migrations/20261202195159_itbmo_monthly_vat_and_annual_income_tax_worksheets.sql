create table public.accounting_tax_worksheets (
  entity_key text not null references public.accounting_entities(entity_key),
  tax text not null check(tax in ('iva','isu')),
  period_start date not null check(extract(day from period_start)=1),
  revision integer not null check(revision>0),
  inputs jsonb not null check(jsonb_typeof(inputs)='object'),
  result jsonb not null check(jsonb_typeof(result)='object'),
  evidence text not null check(char_length(btrim(evidence)) between 5 and 500),
  recorded_by uuid not null references public.profiles(id),
  recorded_at timestamptz not null default now(),
  primary key(entity_key,tax,period_start,revision)
);
alter table public.accounting_tax_worksheets enable row level security;
revoke all on public.accounting_tax_worksheets from public,anon,authenticated,service_role;
grant select,insert on public.accounting_tax_worksheets to service_role;

create function public.itbmo_tax_worksheet(
  p_entity text,p_profile uuid,p_tax text,p_period date,p_action text default 'read',
  p_values jsonb default null,p_evidence text default null,p_revision integer default null
) returns jsonb language plpgsql volatile security invoker set search_path='' as $$
declare
  may_edit boolean;
  saved public.accounting_tax_worksheets%rowtype;
  end_exclusive date;
  names text[];
  key text;
  amount numeric[];
  net numeric;
  gross numeric;
  exempt numeric;
  after_credits numeric;
  calculated jsonb;
  reference_data jsonb;
  expenses_pending bigint;
  sales_pending bigint;
begin
  select m.can_edit into may_edit from public.accounting_entity_memberships m
    join public.accounting_members a using(profile_id) join public.profiles p on p.id=m.profile_id
    where m.entity_key=p_entity and m.profile_id=p_profile and a.enabled and p.email_verified and p.account_status='active';
  if p_entity is distinct from 'itbmo-cr' or not found or (p_action='save' and not may_edit) then
    return jsonb_build_object('status','forbidden'); end if;
  if not coalesce(p_tax in ('iva','isu'),false) or not coalesce(p_action in ('read','calculate','save'),false)
    or p_period is null or p_period not between date '1900-01-01' and date '2199-12-31'
    or extract(day from p_period)<>1 or (p_tax='isu' and extract(month from p_period)<>1) then
    return jsonb_build_object('status','invalid'); end if;
  end_exclusive:=case when p_tax='iva' then (p_period+interval '1 month')::date else (p_period+interval '1 year')::date end;
  if p_action='save' then
    perform pg_advisory_xact_lock(hashtextextended(p_entity||':fiscal-worksheet:'||p_tax||':'||p_period::text,0));
  end if;
  select * into saved from public.accounting_tax_worksheets
    where entity_key=p_entity and tax=p_tax and period_start=p_period order by revision desc limit 1;

  if p_action='read' then
    select count(*) into expenses_pending from public.accounting_documents d
      where d.entity_key=p_entity and d.ready and d.direction='expense'
        and d.issue_date>=p_period and d.issue_date<end_exclusive
        and case when p_tax='iva' then d.vat_treatment in ('pending','partial') and (d.tax is null or d.tax>0)
          else d.income_tax_treatment in ('pending','partial') end;
    select count(*) into sales_pending from public.accounting_billing_sales s
      where s.processing_environment='sandbox' and s.provider='paypal'
        and s.paid_at>=p_period::timestamp at time zone 'America/Costa_Rica'
        and s.paid_at<end_exclusive::timestamp at time zone 'America/Costa_Rica'
        and not exists(select 1 from public.accounting_journal_entries e where e.entity_key=p_entity and e.billing_payment_id=s.payment_id);
    with journal as (
      select e.currency, count(distinct e.id) as entries,
        coalesce(sum(l.credit-l.debit) filter(where l.code='2200' and
          (e.billing_payment_id is not null or e.refund_sale_entry_id is not null)),0.00) as vat,
        coalesce(sum(l.credit-l.debit) filter(where a.account_type in ('income','cost','expense')),0.00) as book_result
      from public.accounting_journal_entries e
      join public.accounting_journal_lines l on l.entity_key=e.entity_key and l.entry_id=e.id
      join public.accounting_chart_accounts a on a.entity_key=l.entity_key and a.code=l.code
      where e.entity_key=p_entity and e.entry_date>=p_period and e.entry_date<end_exclusive and e.opening_batch_id is null
      group by e.currency
    )
    select coalesce(jsonb_agg(jsonb_build_object('currency',currency,'entries',entries,
      'amount',(case when p_tax='iva' then vat else book_result end)::text) order by currency),'[]'::jsonb)
    into reference_data from journal;
    return jsonb_build_object('status','detail','can_edit',may_edit,'starts',p_period,'ends',end_exclusive-1,
      'supported',p_tax='iva' or extract(year from p_period)=2026,
      'revision',coalesce(saved.revision,0),'inputs',saved.inputs,'result',saved.result,'evidence',saved.evidence,
      'accounting',reference_data,'expense_review_count',expenses_pending,'unposted_sales',sales_pending);
  end if;

  if p_tax='isu' and extract(year from p_period)<>2026 then return jsonb_build_object('status','unsupported_period'); end if;
  if jsonb_typeof(p_values) is distinct from 'object' then return jsonb_build_object('status','invalid'); end if;
  names:=case when p_tax='iva' then array['debit','credit','carry'] else array['base','used_exemption','credits','payments'] end;
  amount:=array[]::numeric[];
  if (select count(*) from jsonb_object_keys(p_values))<>cardinality(names) then return jsonb_build_object('status','invalid'); end if;
  foreach key in array names loop
    if not coalesce((p_values->>key) ~ '^-?[0-9]{1,13}(\.[0-9]{1,2})?$',false)
      or (key not in ('base','debit') and left(p_values->>key,1)='-') then return jsonb_build_object('status','invalid'); end if;
    amount:=array_append(amount,(p_values->>key)::numeric);
  end loop;

  if p_tax='iva' then
    net:=amount[1]-amount[2]-amount[3];
    calculated:=jsonb_build_object('payable',greatest(net,0)::numeric(16,2)::text,
      'credit_balance',greatest(-net,0)::numeric(16,2)::text,'rules','iva-cr-1');
  else
    exempt:=greatest(6244000-amount[2],0);
    gross:=round(greatest(least(amount[1],8329000)-exempt,0)*0.10
      +greatest(least(amount[1],10414000)-8329000,0)*0.15
      +greatest(least(amount[1],20872000)-10414000,0)*0.20
      +greatest(amount[1]-20872000,0)*0.25,2);
    after_credits:=greatest(gross-amount[3],0);
    net:=after_credits-amount[4];
    calculated:=jsonb_build_object('exemption',exempt::numeric(16,2)::text,'gross',gross::numeric(16,2)::text,
      'after_credits',after_credits::numeric(16,2)::text,'payable',greatest(net,0)::numeric(16,2)::text,
      'excess_payments',greatest(-net,0)::numeric(16,2)::text,'rules','isu-pfal-cr-2026');
  end if;
  if p_action='save' then
    if coalesce(char_length(btrim(p_evidence)),0) not between 5 and 500
      or p_revision is null or p_revision<0 or p_revision>=2147483647 then return jsonb_build_object('status','invalid'); end if;
    if p_revision<>coalesce(saved.revision,0) then return jsonb_build_object('status','conflict'); end if;
    insert into public.accounting_tax_worksheets(entity_key,tax,period_start,revision,inputs,result,evidence,recorded_by)
      values(p_entity,p_tax,p_period,p_revision+1,p_values,calculated,btrim(p_evidence),p_profile);
  end if;
  return jsonb_build_object('status',case when p_action='save' then 'saved' else 'calculated' end,'result',calculated);
end;
$$;
revoke all on function public.itbmo_tax_worksheet(text,uuid,text,date,text,jsonb,text,integer) from public,anon,authenticated;
grant execute on function public.itbmo_tax_worksheet(text,uuid,text,date,text,jsonb,text,integer) to service_role;
