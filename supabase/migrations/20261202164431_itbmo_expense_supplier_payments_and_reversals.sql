create table public.accounting_expense_movements (
  entity_key text not null,
  document_id uuid not null references public.accounting_document_expense_posts(document_id),
  entry_id uuid primary key,
  operation text not null check (operation in ('payment','reversal')),
  reverses_entry_id uuid,
  reference text,
  evidence text not null check (char_length(btrim(evidence)) between 5 and 500),
  foreign key (entity_key,entry_id) references public.accounting_journal_entries(entity_key,id),
  foreign key (entity_key,reverses_entry_id) references public.accounting_journal_entries(entity_key,id),
  check (
    (operation='payment' and reverses_entry_id is null and coalesce(reference ~ '^[A-Z0-9][A-Z0-9/_.-]{2,79}$',false))
    or (operation='reversal' and reverses_entry_id is not null and reference is null)
  ),
  unique (document_id, reference),
  unique (reverses_entry_id)
);
create index accounting_expense_movements_document_idx on public.accounting_expense_movements(document_id);
alter table public.accounting_expense_movements enable row level security;
revoke all on public.accounting_expense_movements from public,anon,authenticated,service_role;
grant select,insert on public.accounting_expense_movements to service_role;

create function public.itbmo_expense_movement(
  p_entity text, p_profile uuid, p_document uuid, p_action text default 'inspect',
  p_post boolean default false, p_date date default null, p_amount text default null,
  p_reference text default null, p_evidence text default null, p_target uuid default null
) returns jsonb language plpgsql volatile security invoker set search_path='' as $$
declare
  expense public.accounting_document_expense_posts%rowtype;
  original public.accounting_journal_entries%rowtype;
  target public.accounting_journal_entries%rowtype;
  existing record;
  history jsonb;
  outstanding numeric;
  last_date date;
  reversed boolean;
  entry uuid;
  amount numeric;
  proposal jsonb;
begin
  if p_entity is distinct from 'itbmo-cr' or p_post is null or not exists (
    select 1 from public.accounting_entity_memberships m join public.accounting_members a using(profile_id)
    join public.profiles p on p.id=m.profile_id
    where m.entity_key=p_entity and m.profile_id=p_profile and (not p_post or m.can_edit)
      and a.enabled and p.email_verified and p.account_status='active'
  ) then return jsonb_build_object('status','forbidden'); end if;
  if not coalesce(p_action in ('inspect','payment','reversal'),false) or (p_action='inspect' and p_post) then
    return jsonb_build_object('status','invalid');
  end if;
  if p_post then
    perform pg_advisory_xact_lock(hashtextextended(p_entity||':expense-movements:'||p_document,0));
  end if;
  select * into expense from public.accounting_document_expense_posts where entity_key=p_entity and document_id=p_document;
  if not found then return jsonb_build_object('status','missing'); end if;
  select * into strict original from public.accounting_journal_entries where entity_key=p_entity and id=expense.entry_id;
  select coalesce(jsonb_agg(jsonb_build_object('entry_id',e.id,'operation',m.operation,'target',m.reverses_entry_id,
    'reference',m.reference,'evidence',m.evidence,'date',e.entry_date,'amount',e.total::text,
    'reversed',undo.entry_id is not null,'author',concat_ws(' ',p.first_name,p.last_name)) order by e.entry_date,e.posted_at,e.id),'[]'),
    greatest(original.entry_date,max(e.entry_date)),
    coalesce(sum(e.total) filter (where m.operation='payment' and undo.entry_id is null),0),
    coalesce(bool_or(m.reverses_entry_id=original.id),false)
    into history,last_date,outstanding,reversed
    from public.accounting_expense_movements m
    join public.accounting_journal_entries e on e.entity_key=m.entity_key and e.id=m.entry_id
    join public.profiles p on p.id=e.posted_by
    left join public.accounting_expense_movements undo on undo.reverses_entry_id=m.entry_id
    where m.entity_key=p_entity and m.document_id=p_document;
  outstanding:=case when reversed or expense.payment_mode='bank' then 0 else original.total-outstanding end;

  if p_action='inspect' then
    return jsonb_build_object('status','detail','entry_id',original.id,'currency',original.currency,
      'date',original.entry_date,'last_date',last_date,'total',original.total::text,
      'outstanding',outstanding::numeric(15,2)::text,'reversed',reversed,'mode',expense.payment_mode,'history',history);
  end if;
  if p_date is null or p_date<date '1900-01-01' or p_date>=date '2200-01-01'
    or coalesce(char_length(btrim(p_evidence)),0) not between 5 and 500 then
    return jsonb_build_object('status','invalid');
  end if;

  if p_action='payment' then
    if not coalesce(p_reference ~ '^[A-Z0-9][A-Z0-9/_.-]{2,79}$',false)
      or not coalesce(p_amount ~ '^[0-9]{1,13}(\.[0-9]{1,2})?$',false) then
      return jsonb_build_object('status','invalid');
    end if;
    amount:=p_amount::numeric;
    select e.id,e.entry_date,e.total,m.evidence into existing from public.accounting_expense_movements m
      join public.accounting_journal_entries e on e.entity_key=m.entity_key and e.id=m.entry_id
      where m.document_id=p_document and m.reference=p_reference;
    if found then
      if (existing.entry_date,existing.total,existing.evidence)=(p_date,amount,btrim(p_evidence)) then
        return jsonb_build_object('status','posted','entry_id',existing.id);
      end if;
      return jsonb_build_object('status','reference_conflict');
    end if;
    if expense.payment_mode<>'payable' or reversed then return jsonb_build_object('status','unavailable'); end if;
    if amount<=0 or amount>outstanding then return jsonb_build_object('status','amount_review'); end if;
    select jsonb_agg(jsonb_build_object('code',a.code,'name',a.name,
      'debit',(case when a.code='2100' then amount else 0 end)::numeric(15,2)::text,
      'credit',(case when a.code='1100' then amount else 0 end)::numeric(15,2)::text) order by a.code desc)
      into proposal from public.accounting_chart_accounts a
      where a.entity_key=p_entity and a.postable and a.code in ('1100','2100');
    if coalesce(jsonb_array_length(proposal),0)<>2 then return jsonb_build_object('status','accounts_missing'); end if;
  else
    if p_target=original.id then
      target:=original;
    else
      select e.* into target from public.accounting_expense_movements m join public.accounting_journal_entries e
        on e.entity_key=m.entity_key and e.id=m.entry_id
        where m.entity_key=p_entity and m.document_id=p_document and m.operation='payment' and m.entry_id=p_target;
      if not found then return jsonb_build_object('status','missing'); end if;
    end if;
    select e.id,e.entry_date,m.evidence into existing from public.accounting_expense_movements m
      join public.accounting_journal_entries e on e.entity_key=m.entity_key and e.id=m.entry_id
      where m.reverses_entry_id=target.id;
    if found then
      if (existing.entry_date,existing.evidence)=(p_date,btrim(p_evidence)) then
        return jsonb_build_object('status','posted','entry_id',existing.id);
      end if;
      return jsonb_build_object('status','already_reversed');
    end if;
    if p_target=original.id and expense.payment_mode='payable' and outstanding<>original.total then
      return jsonb_build_object('status','payments_active');
    end if;
    amount:=target.total;
    select jsonb_agg(jsonb_build_object('code',l.code,'name',a.name,'debit',l.credit::text,'credit',l.debit::text)
      order by l.credit desc,l.code) into proposal
      from public.accounting_journal_lines l
      join public.accounting_chart_accounts a on a.entity_key=l.entity_key and a.code=l.code and a.postable
      where l.entity_key=p_entity and l.entry_id=target.id;
    if coalesce(jsonb_array_length(proposal),0)<>target.line_count then
      return jsonb_build_object('status','accounts_missing');
    end if;
  end if;

  if p_date<last_date then return jsonb_build_object('status','date_review'); end if;
  if (select blocked from public.accounting_period_events where entity_key=p_entity
    and period_start=date_trunc('month',p_date::timestamp)::date order by version desc limit 1) then
    return jsonb_build_object('status','period_blocked');
  end if;
  if not p_post then
    return jsonb_build_object('status','preview','date',p_date,'currency',original.currency,'lines',proposal);
  end if;
  insert into public.accounting_journal_entries(entity_key,entry_date,currency,line_count,total,posted_by)
    values(p_entity,p_date,original.currency,jsonb_array_length(proposal),amount,p_profile) returning id into entry;
  insert into public.accounting_journal_lines(entity_key,entry_id,code,debit,credit)
    select p_entity,entry,l.code,l.debit,l.credit from jsonb_to_recordset(proposal) as l(code text,debit numeric,credit numeric);
  insert into public.accounting_expense_movements(entity_key,document_id,entry_id,operation,reverses_entry_id,reference,evidence)
    values(p_entity,p_document,entry,p_action,target.id,case when p_action='payment' then p_reference end,btrim(p_evidence));
  return jsonb_build_object('status','posted','entry_id',entry);
end;
$$;
revoke all on function public.itbmo_expense_movement(text,uuid,uuid,text,boolean,date,text,text,text,uuid)
  from public,anon,authenticated;
grant execute on function public.itbmo_expense_movement(text,uuid,uuid,text,boolean,date,text,text,text,uuid)
  to service_role;

create or replace function public.itbmo_accounting_reports(
  p_entity text, p_profile uuid, p_month date, p_currency text, p_code text default null, p_offset integer default 0
) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  next_month date;
  history jsonb;
  response jsonb;
begin
  if not exists (
    select 1 from public.accounting_entity_memberships m
    join public.accounting_members a using (profile_id)
    join public.profiles p on p.id = m.profile_id
    where m.entity_key = p_entity and m.profile_id = p_profile
      and a.enabled and p.email_verified and p.account_status = 'active'
  ) then return jsonb_build_object('status','forbidden'); end if;
  if p_month is null or p_month < date '1900-01-01' or p_month >= date '2200-01-01'
    or extract(day from p_month) <> 1 or p_offset is null or p_offset < 0 or p_offset > 100000
    or not exists (select 1 from public.accounting_entity_currencies
      where entity_key=p_entity and currency=p_currency) then
    return jsonb_build_object('status','invalid');
  end if;
  next_month := (p_month + interval '1 month')::date;
  if p_code is not null then
    if not exists (select 1 from public.accounting_chart_accounts
      where entity_key=p_entity and code=p_code) then
      return jsonb_build_object('status','invalid');
    end if;
    with entries as (
      select e.id, e.entry_date, e.opening_batch_id is not null as opening, l.debit, l.credit
      from public.accounting_journal_lines l
      join public.accounting_journal_entries e on e.entity_key=l.entity_key and e.id=l.entry_id
      where l.entity_key=p_entity and l.code=p_code and e.currency=p_currency and e.entry_date<next_month
    ), previous as (
      select coalesce(sum(debit-credit),0.00) balance from entries where entry_date<p_month
    ), movements as (
      select id,entry_date,opening,debit,credit,
        (select balance from previous) + sum(debit-credit) over(order by entry_date,id rows unbounded preceding) as balance
      from entries where entry_date>=p_month
      order by entry_date,id limit 51 offset p_offset
    ), page as (
      select * from movements order by entry_date,id limit 50
    )
    select jsonb_build_object('initial',(select balance::text from previous),
      'closing',((select balance from previous) +
        (select coalesce(sum(debit-credit),0.00) from entries where entry_date>=p_month))::text,
      'more',(select count(*)>50 from movements),
      'rows',coalesce((select jsonb_agg(jsonb_build_object('id',page.id,'date',page.entry_date,'opening',page.opening,
        'debit',page.debit::text,'credit',page.credit::text,'balance',page.balance::text,
        'source',case when sent.departure_id is not null then 'paypal_departure'
          when received.deposit_id is not null then 'bank_credit' when page.opening then 'opening'
          when e.refund_sale_entry_id is not null then 'refund' when e.fee_sale_entry_id is not null then 'fee'
          when e.billing_payment_id is not null then 'sale' when e.affiliate_document_id is not null then 'affiliate'
          when expense.entry_id is not null then 'expense'
          when movement.operation='payment' then 'expense_payment' when movement.operation='reversal' then 'expense_reversal' end,
        'source_reference',coalesce(sent.paypal_reference,received.bank_reference,e.refund_paypal_reference,
          e.fee_paypal_reference,e.billing_capture_reference,e.paypal_movement_reference,expense.document_id::text,movement.reference,movement.document_id::text),
        'related_id',coalesce(sent.deposit_id,received.departure_id,e.refund_sale_entry_id,e.fee_sale_entry_id,movement.reverses_entry_id,origin.entry_id)
        ) order by page.entry_date,page.id) from page
        join public.accounting_journal_entries e on e.entity_key=p_entity and e.id=page.id
        left join public.accounting_paypal_bank_transfers sent on sent.entity_key=p_entity and sent.departure_id=page.id
        left join public.accounting_paypal_bank_transfers received on received.entity_key=p_entity and received.deposit_id=page.id
        left join public.accounting_document_expense_posts expense on expense.entity_key=p_entity and expense.entry_id=page.id
        left join public.accounting_expense_movements movement on movement.entity_key=p_entity and movement.entry_id=page.id
        left join public.accounting_document_expense_posts origin on origin.document_id=movement.document_id),'[]'::jsonb))
    into response;
    return response || jsonb_build_object('status','ok');
  end if;

  select coalesce(jsonb_agg(to_jsonb(item) order by item.version desc),'[]'::jsonb) into history from (
    select e.version,e.blocked,e.reason,e.recorded_at,p.first_name,p.last_name
    from public.accounting_period_events e join public.profiles p on p.id=e.recorded_by
    where e.entity_key=p_entity and e.period_start=p_month order by e.version desc limit 10
  ) item;

  with movements as (
    select l.code,
      coalesce(sum(l.debit-l.credit) filter (where e.entry_date<p_month),0.00) as initial,
      coalesce(sum(l.debit) filter (where e.entry_date>=p_month),0.00) as debit,
      coalesce(sum(l.credit) filter (where e.entry_date>=p_month),0.00) as credit
    from public.accounting_journal_entries e
    join public.accounting_journal_lines l on l.entity_key=e.entity_key and l.entry_id=e.id
    where e.entity_key=p_entity and e.currency=p_currency and e.entry_date<next_month
    group by l.code
  ), totals as (
    select m.*, a.name, m.initial+m.debit-m.credit as closing
    from movements m join public.accounting_chart_accounts a on a.entity_key=p_entity and a.code=m.code
    where m.initial<>0 or m.debit<>0 or m.credit<>0
  )
  select jsonb_build_object('status','ok','history',history,
    'debit',coalesce(sum(debit),0.00)::text,'credit',coalesce(sum(credit),0.00)::text,
    'closing_debit',coalesce(sum(greatest(closing,0)),0.00)::text,
    'closing_credit',coalesce(sum(greatest(-closing,0)),0.00)::text,
    'rows',coalesce(jsonb_agg(jsonb_build_object('code',code,'name',name,'initial',initial::text,
      'debit',debit::text,'credit',credit::text,'closing',closing::text) order by code),'[]'::jsonb))
  into response from totals;
  return response;
end;
$$;
