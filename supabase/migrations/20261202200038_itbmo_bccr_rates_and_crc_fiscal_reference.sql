create table public.accounting_bccr_sale_rates (
  entity_key text not null references public.accounting_entities(entity_key),
  effective_date date not null check(effective_date between date '1900-01-01' and date '2199-12-31'),
  revision integer not null check(revision>0),
  crc_per_usd numeric(12,5) not null check(crc_per_usd>0 and crc_per_usd<1000000),
  evidence text not null check(char_length(btrim(evidence)) between 5 and 500),
  recorded_by uuid not null references public.profiles(id),
  recorded_at timestamptz not null default now(),
  primary key(entity_key,effective_date,revision)
);
alter table public.accounting_bccr_sale_rates enable row level security;
revoke all on public.accounting_bccr_sale_rates from public,anon,authenticated,service_role;
grant select,insert on public.accounting_bccr_sale_rates to service_role;

create function public.itbmo_bccr_sale_rate(
  p_entity text,p_profile uuid,p_date date,p_rate text default null,p_evidence text default null,p_revision integer default null
) returns jsonb language plpgsql volatile security invoker set search_path='' as $$
declare
  can_edit boolean;
  latest public.accounting_bccr_sale_rates%rowtype;
begin
  select m.can_edit into can_edit from public.accounting_entity_memberships m
    join public.accounting_members a using(profile_id) join public.profiles p on p.id=m.profile_id
    where m.entity_key=p_entity and m.profile_id=p_profile and a.enabled and p.email_verified and p.account_status='active';
  if p_entity is distinct from 'itbmo-cr' or not found or (p_rate is not null and not can_edit) then
    return jsonb_build_object('status','forbidden'); end if;
  if p_date is null or p_date not between date '1900-01-01' and date '2199-12-31' then
    return jsonb_build_object('status','invalid'); end if;
  if p_rate is not null then
    if not coalesce(p_rate ~ '^[0-9]{1,6}(\.[0-9]{1,5})?$',false)
      or p_revision is null or p_revision not between 0 and 2147483646
      or coalesce(char_length(btrim(p_evidence)),0) not between 5 and 500 then
      return jsonb_build_object('status','invalid'); end if;
    if p_rate::numeric<=0 then return jsonb_build_object('status','invalid'); end if;
    perform pg_advisory_xact_lock(hashtextextended(p_entity||':bccr-sale-rate:'||p_date::text,0));
  end if;

  select * into latest from public.accounting_bccr_sale_rates
    where entity_key=p_entity and effective_date=p_date order by revision desc limit 1;
  if p_rate is not null then
    if coalesce(latest.revision,0)<>p_revision then return jsonb_build_object('status','conflict'); end if;
    if latest.crc_per_usd is distinct from p_rate::numeric or latest.evidence is distinct from btrim(p_evidence) then
      insert into public.accounting_bccr_sale_rates(entity_key,effective_date,revision,crc_per_usd,evidence,recorded_by)
        values(p_entity,p_date,p_revision+1,p_rate::numeric,btrim(p_evidence),p_profile) returning * into latest;
    end if;
  end if;
  return jsonb_build_object('status',case when p_rate is null then 'detail' else 'saved' end,
    'can_edit',can_edit,'date',p_date,'rate',latest.crc_per_usd::text,
    'revision',coalesce(latest.revision,0),'evidence',latest.evidence);
end;
$$;
revoke all on function public.itbmo_bccr_sale_rate(text,uuid,date,text,text,integer) from public,anon,authenticated;
grant execute on function public.itbmo_bccr_sale_rate(text,uuid,date,text,text,integer) to service_role;

create function public.itbmo_fiscal_crc_reference(p_entity text,p_profile uuid,p_tax text,p_period date)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare
  period_end date;
  result jsonb;
begin
  if p_entity is distinct from 'itbmo-cr' or not exists (
    select 1 from public.accounting_entity_memberships m
    join public.accounting_members a using(profile_id) join public.profiles p on p.id=m.profile_id
    where m.entity_key=p_entity and m.profile_id=p_profile
      and a.enabled and p.email_verified and p.account_status='active'
  ) then return jsonb_build_object('status','forbidden'); end if;
  if not coalesce(p_tax in ('iva','isu'),false) or p_period is null or p_period not between date '1900-01-01' and date '2199-12-31'
    or extract(day from p_period)<>1 or (p_tax='isu' and extract(month from p_period)<>1) then
    return jsonb_build_object('status','invalid'); end if;
  period_end:=case when p_tax='iva' then (p_period+interval '1 month')::date else (p_period+interval '1 year')::date end;

  with operations as (
    select e.id,e.entry_date,e.currency,sum(l.credit-l.debit) as original
    from public.accounting_journal_entries e
    join public.accounting_journal_lines l on l.entity_key=e.entity_key and l.entry_id=e.id
    join public.accounting_chart_accounts a on a.entity_key=l.entity_key and a.code=l.code
    where e.entity_key=p_entity and e.entry_date>=p_period and e.entry_date<period_end and e.opening_batch_id is null
      and case when p_tax='iva' then l.code='2200' and (e.billing_payment_id is not null or e.refund_sale_entry_id is not null)
        else a.account_type in ('income','expense','cost') end
    group by e.id,e.entry_date,e.currency
    having sum(l.credit-l.debit)<>0
  ), days as (
    select o.entry_date,o.currency,count(*) n,sum(o.original) original,
      sum(case when o.currency='CRC' then o.original when o.currency='USD' then round(o.original*r.crc_per_usd,2) end) as equivalent,
      r.crc_per_usd as rate,r.revision,r.evidence
    from operations o
    left join lateral (
      select crc_per_usd,revision,evidence from public.accounting_bccr_sale_rates where entity_key=p_entity
        and effective_date=o.entry_date and o.currency='USD' order by revision desc limit 1
    ) r on true
    group by o.entry_date,o.currency,r.crc_per_usd,r.revision,r.evidence
  ), totals as (
    select coalesce(sum(n),0) as entries,
      coalesce(sum(n) filter(where equivalent is null),0) as missing,
      coalesce(sum(equivalent),0.00) as equivalent
    from days
  )
  select jsonb_build_object('status','ok','entries',entries,'missing',missing,
    'amount_crc',case when missing=0 and entries>0 then equivalent::text end,
    'rows',coalesce((select jsonb_agg(jsonb_build_object('date',entry_date,'currency',currency,'count',n,
      'original',original::text,'crc',equivalent::text,'rate',rate::text,'revision',revision,'evidence',evidence)
      order by entry_date,currency) from days),'[]'::jsonb))
  into result from totals;
  return result;
end;
$$;
revoke all on function public.itbmo_fiscal_crc_reference(text,uuid,text,date) from public,anon,authenticated;
grant execute on function public.itbmo_fiscal_crc_reference(text,uuid,text,date) to service_role;
