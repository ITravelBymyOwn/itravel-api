insert into public.accounting_chart_accounts(entity_key,code,name,account_type,normal_side,parent_code,postable) values
  ('itbmo-cr','2210','Impuesto sobre las utilidades por pagar','liability','credit','2000',true),
  ('itbmo-cr','2220','IVA liquidado por pagar','liability','credit','2000',true),
  ('itbmo-cr','6700','Gasto de impuesto sobre las utilidades','expense','debit','6000',true)
on conflict(entity_key,code) do nothing;

create table public.accounting_tax_events (
  id uuid primary key default gen_random_uuid(),
  entity_key text not null,
  tax text not null,
  period_start date not null,
  revision integer not null,
  kind text not null check(kind in ('declaration','accrual','payment')),
  booked_on date not null,
  amount numeric(16,2) not null check(amount>=0),
  reference text not null check(reference ~ '^[A-Z0-9][A-Z0-9/_.-]{2,79}$'),
  evidence text not null check(char_length(btrim(evidence)) between 5 and 500),
  recorded_by uuid not null references public.profiles(id),
  recorded_at timestamptz not null default now(),
  entry_id uuid unique,
  check ((kind='declaration' and entry_id is null) or (kind in ('accrual','payment') and entry_id is not null and amount>0)),
  foreign key(entity_key,tax,period_start,revision) references public.accounting_tax_worksheets(entity_key,tax,period_start,revision),
  foreign key(entity_key,entry_id) references public.accounting_journal_entries(entity_key,id)
);
create unique index accounting_tax_one_declaration_accrual on public.accounting_tax_events(entity_key,tax,period_start,kind)
  where kind in ('declaration','accrual');
create unique index accounting_tax_unique_receipt on public.accounting_tax_events(entity_key,kind,reference)
  where kind in ('declaration','payment');
create index accounting_tax_event_period on public.accounting_tax_events(entity_key,tax,period_start,kind);
alter table public.accounting_tax_events enable row level security;
revoke all on public.accounting_tax_events from public,anon,authenticated,service_role;
grant select,insert on public.accounting_tax_events to service_role;

create function public.itbmo_tax_event(
  p_entity text,p_profile uuid,p_tax text,p_period date,p_action text default 'read',p_date date default null,
  p_amount text default null,p_reference text default null,p_evidence text default null,p_revision integer default null
) returns jsonb language plpgsql volatile security invoker set search_path='' as $$
declare
  may_edit boolean;
  cutoff date;
  period_end date;
  worksheet public.accounting_tax_worksheets%rowtype;
  declaration public.accounting_tax_events%rowtype;
  accrual public.accounting_tax_events%rowtype;
  saved public.accounting_tax_events%rowtype;
  history jsonb;
  amount numeric;
  paid numeric;
  ledger_amount numeric;
  foreign_tax boolean;
  booked date;
  generated uuid;
  dr text;
  cr text;
begin
  select m.can_edit into may_edit from public.accounting_entity_memberships m
    join public.accounting_members a using(profile_id) join public.profiles p on p.id=m.profile_id
    where m.entity_key=p_entity and m.profile_id=p_profile and a.enabled and p.email_verified and p.account_status='active';
  if p_entity is distinct from 'itbmo-cr' or not found or (p_action<>'read' and not may_edit)
    then return jsonb_build_object('status','forbidden'); end if;
  if not coalesce(p_tax in ('iva','isu'),false) or not coalesce(p_action in ('read','declaration','accrual','payment'),false)
    or p_period is null or p_period not between date '1900-01-01' and date '2199-12-31'
    or extract(day from p_period)<>1 or (p_tax='isu' and extract(month from p_period)<>1)
    then return jsonb_build_object('status','invalid'); end if;
  period_end:=(case when p_tax='iva' then p_period+interval '1 month' else p_period+interval '1 year' end)::date-1;
  if p_action<>'read' then
    perform pg_advisory_xact_lock(hashtextextended(p_entity||':fiscal-worksheet:'||p_tax||':'||p_period::text,0));
    if coalesce(char_length(btrim(p_evidence)),0) not between 5 and 500
      or period_end>(now() at time zone 'America/Costa_Rica')::date then return jsonb_build_object('status','invalid'); end if;
  end if;
  select * into declaration from public.accounting_tax_events
    where entity_key=p_entity and tax=p_tax and period_start=p_period and kind='declaration';
  select * into accrual from public.accounting_tax_events
    where entity_key=p_entity and tax=p_tax and period_start=p_period and kind='accrual';
  select coalesce(sum(e.amount),0.00),coalesce(jsonb_agg(jsonb_build_object(
    'amount',e.amount::text,'date',e.booked_on,'reference',e.reference,'evidence',e.evidence,'entry_id',e.entry_id)
    order by e.booked_on,e.recorded_at,e.id),'[]'::jsonb) into paid,history
    from public.accounting_tax_events e where e.entity_key=p_entity and e.tax=p_tax and e.period_start=p_period and e.kind='payment';

  if p_action='read' then
    return jsonb_build_object('status','detail','can_edit',may_edit,'period_end',period_end,
      'declaration',case when declaration.id is not null then jsonb_build_object('date',declaration.booked_on,'amount',declaration.amount::text,
        'revision',declaration.revision,'reference',declaration.reference,'evidence',declaration.evidence) end,
      'accrual_id',accrual.entry_id,'outstanding',case when declaration.id is not null then (declaration.amount-paid)::text end,'payments',history);
  end if;
  if p_action in ('declaration','payment') then
    if p_date is null or p_date<period_end or p_date>(now() at time zone 'America/Costa_Rica')::date
      or not coalesce(p_reference ~ '^[A-Z0-9][A-Z0-9/_.-]{2,79}$',false)
      or not coalesce(p_amount ~ '^[0-9]{1,13}(\.[0-9]{1,2})?$',false) then
      return jsonb_build_object('status','invalid'); end if;
    amount:=p_amount::numeric;
    perform pg_advisory_xact_lock(hashtextextended(p_entity||':tax-receipt:'||p_action||':'||p_reference,0));
    select * into saved from public.accounting_tax_events
      where entity_key=p_entity and kind=p_action and reference=p_reference;
    if found then
      if (saved.tax,saved.period_start,saved.booked_on,saved.amount,saved.evidence)=(p_tax,p_period,p_date,amount,btrim(p_evidence)) then
        return jsonb_build_object('status','saved','entry_id',saved.entry_id); end if;
      return jsonb_build_object('status','conflict');
    end if;
  end if;
  if p_action='declaration' then
    if declaration.id is not null then return jsonb_build_object('status','conflict'); end if;
    select * into worksheet from public.accounting_tax_worksheets
      where entity_key=p_entity and tax=p_tax and period_start=p_period order by revision desc limit 1;
    if not found or worksheet.revision is distinct from p_revision then return jsonb_build_object('status','needs_worksheet'); end if;
    if (worksheet.result->>'payable')::numeric is distinct from amount then return jsonb_build_object('status','amount_mismatch'); end if;
    insert into public.accounting_tax_events(entity_key,tax,period_start,revision,kind,booked_on,amount,reference,evidence,recorded_by)
      values(p_entity,p_tax,p_period,worksheet.revision,p_action,p_date,amount,p_reference,btrim(p_evidence),p_profile);
    return jsonb_build_object('status','saved');
  end if;

  if declaration.id is null then return jsonb_build_object('status','needs_declaration'); end if;
  if p_action='accrual' and accrual.id is not null then return jsonb_build_object('status','saved','entry_id',accrual.entry_id); end if;
  if p_action='payment' and accrual.id is null then return jsonb_build_object('status','needs_accrual'); end if;
  booked:=case when p_action='accrual' then period_end else p_date end;
  select e.entry_date into cutoff from public.accounting_journal_entries e
    where e.entity_key=p_entity and e.opening_batch_id is not null and e.currency='CRC';
  if not found or booked<=cutoff then return jsonb_build_object('status','opening_required'); end if;
  perform pg_advisory_xact_lock(hashtextextended(p_entity||':period:'||date_trunc('month',booked::timestamp)::date::text,0));
  if (select blocked from public.accounting_period_events where entity_key=p_entity
    and period_start=date_trunc('month',booked::timestamp)::date order by version desc limit 1)
    then return jsonb_build_object('status','period_blocked'); end if;

  if p_action='accrual' then
    amount:=declaration.amount;
    if amount<=0 then return jsonb_build_object('status','no_payable'); end if;
    select * into strict worksheet from public.accounting_tax_worksheets
      where entity_key=p_entity and tax=p_tax and period_start=p_period and revision=declaration.revision;
    if p_tax='iva' then
      if (worksheet.inputs->>'credit')::numeric<>0 or (worksheet.inputs->>'carry')::numeric<>0
        then return jsonb_build_object('status','needs_reconciliation'); end if;
      select coalesce(sum(l.credit-l.debit) filter(where e.currency='CRC'),0),
        coalesce(bool_or(e.currency<>'CRC'),false) into ledger_amount,foreign_tax
        from public.accounting_journal_entries e
        join public.accounting_journal_lines l on l.entity_key=e.entity_key and l.entry_id=e.id and l.code='2200'
        where e.entity_key=p_entity and e.entry_date between p_period and period_end
          and (e.billing_payment_id is not null or e.refund_sale_entry_id is not null);
      if foreign_tax or ledger_amount<>amount then return jsonb_build_object('status','needs_reconciliation'); end if;
      dr:='2200'; cr:='2220';
    else
      if (worksheet.inputs->>'payments')::numeric<>0 then return jsonb_build_object('status','needs_reconciliation'); end if;
      dr:='6700'; cr:='2210';
    end if;
    p_reference:=declaration.reference;
  else
    if p_date<declaration.booked_on or amount<=0 or paid+amount>declaration.amount
      then return jsonb_build_object('status','amount_mismatch'); end if;
    dr:=case when p_tax='iva' then '2220' else '2210' end; cr:='1100';
  end if;
  if (select count(*) from public.accounting_chart_accounts where entity_key=p_entity and code in (dr,cr) and postable)<>2
    then return jsonb_build_object('status','accounts_missing'); end if;
  insert into public.accounting_journal_entries(entity_key,entry_date,currency,line_count,total,posted_by)
    values(p_entity,booked,'CRC',2,amount,p_profile) returning id into generated;
  insert into public.accounting_journal_lines(entity_key,entry_id,code,debit,credit)
    values(p_entity,generated,dr,amount,0),(p_entity,generated,cr,0,amount);
  insert into public.accounting_tax_events(entity_key,tax,period_start,revision,kind,booked_on,amount,reference,evidence,recorded_by,entry_id)
    values(p_entity,p_tax,p_period,declaration.revision,p_action,booked,amount,p_reference,btrim(p_evidence),p_profile,generated);
  return jsonb_build_object('status','saved','entry_id',generated);
end;
$$;
revoke all on function public.itbmo_tax_event(text,uuid,text,date,text,date,text,text,text,integer) from public,anon,authenticated;
grant execute on function public.itbmo_tax_event(text,uuid,text,date,text,date,text,text,text,integer) to service_role;

CREATE OR REPLACE FUNCTION public.itbmo_accounting_reports(p_entity text, p_profile uuid, p_month date, p_currency text, p_code text DEFAULT NULL::text, p_offset integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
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
          when movement.operation='payment' then 'expense_payment' when movement.operation='reversal' then 'expense_reversal'
          when historical.entry_id is not null then 'historical'
          when tax.kind='payment' then 'tax_payment' when tax.kind='accrual' then 'tax_accrual' end,
        'source_reference',coalesce(sent.paypal_reference,received.bank_reference,e.refund_paypal_reference,
          e.fee_paypal_reference,e.billing_capture_reference,e.paypal_movement_reference,expense.document_id::text,movement.reference,movement.document_id::text,historical.reference,tax.reference),
        'source_description',coalesce(historical.concept,upper(tax.tax)||' · '||tax.period_start::text),
        'related_id',coalesce(sent.deposit_id,received.departure_id,e.refund_sale_entry_id,e.fee_sale_entry_id,movement.reverses_entry_id,origin.entry_id,allocation.entry_id)
        ) order by page.entry_date,page.id) from page
        join public.accounting_journal_entries e on e.entity_key=p_entity and e.id=page.id
        left join public.accounting_paypal_bank_transfers sent on sent.entity_key=p_entity and sent.departure_id=page.id
        left join public.accounting_paypal_bank_transfers received on received.entity_key=p_entity and received.deposit_id=page.id
        left join public.accounting_document_expense_posts expense on expense.entity_key=p_entity and expense.entry_id=page.id
        left join public.accounting_expense_movements movement on movement.entity_key=p_entity and movement.entry_id=page.id
        left join public.accounting_document_expense_posts origin on origin.document_id=movement.expense_document_id
        left join public.accounting_opening_payables allocation on allocation.id=movement.opening_allocation_id
        left join public.accounting_historical_entries historical on historical.entity_key=p_entity and historical.entry_id=page.id
        left join public.accounting_tax_events tax on tax.entity_key=p_entity and tax.entry_id=page.id),'[]'::jsonb))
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
$function$;
