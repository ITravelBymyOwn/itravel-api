create table public.accounting_historical_entries (
  entity_key text not null,
  reference text not null check(reference ~ '^[A-Z0-9][A-Z0-9/_.-]{2,79}$'),
  entry_id uuid not null unique,
  concept text not null check(char_length(btrim(concept)) between 3 and 240),
  evidence text not null check(char_length(btrim(evidence)) between 5 and 500),
  payload jsonb not null check(jsonb_typeof(payload)='object'),
  primary key(entity_key,reference),
  foreign key(entity_key,entry_id) references public.accounting_journal_entries(entity_key,id)
);
alter table public.accounting_historical_entries enable row level security;
revoke all on public.accounting_historical_entries from public,anon,authenticated,service_role;
grant select,insert on public.accounting_historical_entries to service_role;

create function public.itbmo_historical_journal(
  p_entity text,p_profile uuid,p_entries jsonb,p_evidence text,p_post boolean default false
) returns jsonb language plpgsql volatile security invoker set search_path='' as $$
declare
  basis public.accounting_journal_entries%rowtype;
  item record;
  lines jsonb;
  line_count integer;
  debit_total numeric;
  credit_total numeric;
  dated date;
  existing public.accounting_historical_entries%rowtype;
  entry_id_value uuid;
  canonical jsonb;
  planned jsonb:='[]';
  response jsonb:='[]';
  state text;
  can_edit boolean;
begin
  select m.can_edit into can_edit from public.accounting_entity_memberships m
    join public.accounting_members a using(profile_id) join public.profiles p on p.id=m.profile_id
    where m.entity_key=p_entity and m.profile_id=p_profile and a.enabled and p.email_verified and p.account_status='active';
  if p_entity is distinct from 'itbmo-cr' or not found or p_post is null or (p_post and not can_edit) then
    return jsonb_build_object('status','forbidden');
  end if;
  if jsonb_typeof(p_entries) is distinct from 'array' then return jsonb_build_object('status','invalid'); end if;
  if jsonb_array_length(p_entries) not between 1 and 100 or coalesce(char_length(btrim(p_evidence)),0) not between 5 and 500
    or exists(select 1 from jsonb_array_elements(p_entries) e where jsonb_typeof(e)<>'object') then
    return jsonb_build_object('status','invalid');
  end if;
  if (select count(distinct e->>'reference') from jsonb_array_elements(p_entries) e)<>jsonb_array_length(p_entries)
    then return jsonb_build_object('status','invalid'); end if;
  if p_post then perform pg_advisory_xact_lock(hashtextextended(p_entity||':historical-journal',0)); end if;
  select * into basis from public.accounting_journal_entries where entity_key=p_entity and opening_batch_id is not null;
  if not found then return jsonb_build_object('status','opening_pending'); end if;

  for item in select j.* from jsonb_to_recordset(p_entries)
    as j(reference text,entry_date text,currency text,concept text,lines jsonb) order by j.entry_date,j.reference
  loop
    if not coalesce(item.reference ~ '^[A-Z0-9][A-Z0-9/_.-]{2,79}$',false)
      or not coalesce(item.entry_date ~ '^(19|20|21)[0-9]{2}-[0-9]{2}-[0-9]{2}$',false)
      or not coalesce(char_length(btrim(item.concept)) between 3 and 240,false)
      or jsonb_typeof(item.lines) is distinct from 'array' then return jsonb_build_object('status','invalid'); end if;
    begin
      dated:=item.entry_date::date;
    exception when datetime_field_overflow or invalid_datetime_format then return jsonb_build_object('status','invalid');
    end;
    if item.currency is distinct from basis.currency or dated<=basis.entry_date then
      return jsonb_build_object('status','basis_mismatch','reference',item.reference,'cutoff',basis.entry_date,'currency',basis.currency);
    end if;
    if jsonb_array_length(item.lines) not between 2 and 25
      or exists(select 1 from jsonb_array_elements(item.lines) l where jsonb_typeof(l)<>'object') then
      return jsonb_build_object('status','invalid','reference',item.reference); end if;
    if exists(select 1 from jsonb_to_recordset(item.lines) as l(code text,debit text,credit text)
      where not coalesce(code ~ '^[0-9]{4}$' and debit ~ '^[0-9]{1,13}(\.[0-9]{1,2})?$'
        and credit ~ '^[0-9]{1,13}(\.[0-9]{1,2})?$',false)) then
      return jsonb_build_object('status','invalid','reference',item.reference);
    end if;
    if exists(select 1 from jsonb_to_recordset(item.lines) as l(code text,debit numeric,credit numeric)
      where (debit=0)=(credit=0)) then return jsonb_build_object('status','invalid','reference',item.reference); end if;
    select count(*), sum(l.debit), sum(l.credit),
      jsonb_agg(jsonb_build_object('code',l.code,'debit',l.debit::numeric(15,2)::text,'credit',l.credit::numeric(15,2)::text) order by l.code)
      into line_count,debit_total,credit_total,lines
      from jsonb_to_recordset(item.lines) as l(code text,debit numeric,credit numeric)
      join public.accounting_chart_accounts a on a.entity_key=p_entity and a.code=l.code and a.postable;
    if line_count<>jsonb_array_length(item.lines) or
      (select count(distinct l->>'code') from jsonb_array_elements(lines) l)<>line_count then
      return jsonb_build_object('status','invalid_account','reference',item.reference); end if;
    if debit_total<>credit_total or debit_total>=10000000000000 then
      return jsonb_build_object('status','unbalanced','reference',item.reference); end if;
    canonical:=jsonb_build_object('date',dated,'currency',item.currency,'concept',btrim(item.concept),'lines',lines);
    select * into existing from public.accounting_historical_entries where entity_key=p_entity and reference=item.reference;
    if found then
      if existing.payload<>canonical then return jsonb_build_object('status','reference_conflict','reference',item.reference); end if;
      state:='existing';
    else
      if exists(select 1 from public.accounting_journal_entries e where e.entity_key=p_entity and item.reference in
        (upper(e.billing_capture_reference),upper(e.paypal_movement_reference),upper(e.fee_paypal_reference),upper(e.refund_paypal_reference)))
        then return jsonb_build_object('status','reference_conflict','reference',item.reference); end if;
      if (select blocked from public.accounting_period_events where entity_key=p_entity
        and period_start=date_trunc('month',dated::timestamp)::date order by version desc limit 1) then
        return jsonb_build_object('status','period_blocked','reference',item.reference); end if;
      state:='new';
    end if;
    planned:=planned||jsonb_build_array(canonical||jsonb_build_object('reference',item.reference,'state',state,
      'entry_id',existing.entry_id,'total',debit_total::numeric(15,2)::text));
  end loop;

  for item in select j.* from jsonb_to_recordset(planned) as j(reference text,date date,currency text,concept text,lines jsonb,
    state text,entry_id uuid,total text)
  loop
    entry_id_value:=item.entry_id;
    state:=item.state;
    if p_post and state='new' then
      insert into public.accounting_journal_entries(entity_key,entry_date,currency,line_count,total,posted_by)
        values(p_entity,item.date,item.currency,jsonb_array_length(item.lines),item.total::numeric,p_profile) returning id into entry_id_value;
      insert into public.accounting_journal_lines(entity_key,entry_id,code,debit,credit)
        select p_entity,entry_id_value,l.code,l.debit,l.credit from jsonb_to_recordset(item.lines) as l(code text,debit numeric,credit numeric);
      insert into public.accounting_historical_entries(entity_key,reference,entry_id,concept,evidence,payload)
        values(p_entity,item.reference,entry_id_value,item.concept,btrim(p_evidence),
          jsonb_build_object('date',item.date,'currency',item.currency,'concept',item.concept,'lines',item.lines));
      state:='posted';
    end if;
    response:=response||jsonb_build_array(to_jsonb(item)||jsonb_build_object('state',state,'entry_id',entry_id_value));
  end loop;
  return jsonb_build_object('status',case when p_post then 'posted' else 'preview' end,'entries',response);
end;
$$;
revoke all on function public.itbmo_historical_journal(text,uuid,jsonb,text,boolean) from public,anon,authenticated;
grant execute on function public.itbmo_historical_journal(text,uuid,jsonb,text,boolean) to service_role;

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
          when historical.entry_id is not null then 'historical' end,
        'source_reference',coalesce(sent.paypal_reference,received.bank_reference,e.refund_paypal_reference,
          e.fee_paypal_reference,e.billing_capture_reference,e.paypal_movement_reference,expense.document_id::text,movement.reference,movement.document_id::text,historical.reference),
        'source_description',historical.concept,
        'related_id',coalesce(sent.deposit_id,received.departure_id,e.refund_sale_entry_id,e.fee_sale_entry_id,movement.reverses_entry_id,origin.entry_id,allocation.entry_id)
        ) order by page.entry_date,page.id) from page
        join public.accounting_journal_entries e on e.entity_key=p_entity and e.id=page.id
        left join public.accounting_paypal_bank_transfers sent on sent.entity_key=p_entity and sent.departure_id=page.id
        left join public.accounting_paypal_bank_transfers received on received.entity_key=p_entity and received.deposit_id=page.id
        left join public.accounting_document_expense_posts expense on expense.entity_key=p_entity and expense.entry_id=page.id
        left join public.accounting_expense_movements movement on movement.entity_key=p_entity and movement.entry_id=page.id
        left join public.accounting_document_expense_posts origin on origin.document_id=movement.expense_document_id
        left join public.accounting_opening_payables allocation on allocation.id=movement.opening_allocation_id
        left join public.accounting_historical_entries historical on historical.entity_key=p_entity and historical.entry_id=page.id),'[]'::jsonb))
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
