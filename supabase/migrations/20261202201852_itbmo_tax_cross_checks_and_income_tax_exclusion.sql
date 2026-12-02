CREATE OR REPLACE FUNCTION public.itbmo_tax_event(p_entity text, p_profile uuid, p_tax text, p_period date, p_action text DEFAULT 'read'::text, p_date date DEFAULT NULL::date, p_amount text DEFAULT NULL::text, p_reference text DEFAULT NULL::text, p_evidence text DEFAULT NULL::text, p_revision integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
    if p_action='payment' then
      perform pg_advisory_xact_lock(hashtextextended(p_entity||':historical-journal',0));
      if exists(select 1 from public.accounting_historical_entries h where h.entity_key=p_entity and h.reference=p_reference)
        then return jsonb_build_object('status','conflict'); end if;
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
    if exists(select 1 from public.accounting_journal_entries e
      join public.accounting_journal_lines l on l.entity_key=e.entity_key and l.entry_id=e.id
      where e.entity_key=p_entity and e.entry_date=period_end and e.currency='CRC' and l.code=cr and l.credit>0)
      then return jsonb_build_object('status','needs_reconciliation'); end if;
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
$function$;

CREATE OR REPLACE FUNCTION public.itbmo_historical_journal(p_entity text, p_profile uuid, p_entries jsonb, p_evidence text, p_post boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
      if exists(select 1 from public.accounting_tax_events t where t.entity_key=p_entity and t.kind='payment' and t.reference=item.reference)
        then return jsonb_build_object('status','reference_conflict','reference',item.reference); end if;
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
$function$;

CREATE OR REPLACE FUNCTION public.itbmo_tax_worksheet(p_entity text, p_profile uuid, p_tax text, p_period date, p_action text DEFAULT 'read'::text, p_values jsonb DEFAULT NULL::jsonb, p_evidence text DEFAULT NULL::text, p_revision integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
        coalesce(sum(l.credit-l.debit) filter(where a.account_type in ('income','cost','expense') and a.code<>'6700'),0.00) as book_result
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
$function$;

CREATE OR REPLACE FUNCTION public.itbmo_fiscal_crc_reference(p_entity text, p_profile uuid, p_tax text, p_period date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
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
        else a.account_type in ('income','expense','cost') and a.code<>'6700' end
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
$function$;

CREATE OR REPLACE FUNCTION public.itbmo_document_expense(p_entity text, p_profile uuid, p_document uuid, p_post boolean DEFAULT false, p_account text DEFAULT NULL::text, p_mode text DEFAULT NULL::text, p_evidence text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  doc public.accounting_documents%rowtype;
  settings public.accounting_opening_settings%rowtype;
  entry uuid;
  source_identity text;
  allowed_accounts jsonb;
  contra text;
  proposal jsonb;
  gate text := 'ready';
begin
  if p_entity is distinct from 'itbmo-cr' or p_post is null or not exists (
    select 1 from public.accounting_entity_memberships m join public.accounting_members a using(profile_id)
    join public.profiles p on p.id=m.profile_id
    where m.entity_key=p_entity and m.profile_id=p_profile and (not p_post or m.can_edit)
      and a.enabled and p.email_verified and p.account_status='active'
  ) then return jsonb_build_object('status','forbidden'); end if;
  select id into doc.id from public.accounting_documents where id=p_document and entity_key=p_entity;
  if not found then return jsonb_build_object('status','missing'); end if;
  select entry_id into entry from public.accounting_document_expense_posts where entity_key=p_entity and document_id=p_document;
  if found then return jsonb_build_object('status','posted','entry_id',entry); end if;
  select * into strict doc from public.accounting_documents where id=p_document and entity_key=p_entity;
  if not doc.ready or doc.direction<>'expense' or doc.document_kind not in ('invoice','receipt')
    or doc.total is null or doc.total<=0 or doc.total>=10000000000000 or doc.total<>trunc(doc.total,2)
    then return jsonb_build_object('status','ineligible'); end if;
  if coalesce(doc.tax,0)>0 and doc.vat_treatment not in ('ineligible','not_applicable')
    then return jsonb_build_object('status','tax_review'); end if;
  if doc.subtotal is not null and doc.subtotal+coalesce(doc.tax,0)<>doc.total
    then return jsonb_build_object('status','amount_review'); end if;
  source_identity:=case when doc.document_key is not null then 'key:'||doc.document_key
    when nullif(btrim(doc.document_number),'') is not null then jsonb_build_array(
      lower(coalesce(nullif(btrim(doc.issuer_id),''),btrim(doc.issuer))),lower(btrim(doc.document_number)))::text end;
  if source_identity is null then return jsonb_build_object('status','reference_missing'); end if;
  if p_post then perform pg_advisory_xact_lock(hashtextextended(p_entity||':expense:'||source_identity,0)); end if;
  if exists(select 1 from public.accounting_opening_payables where entity_key=p_entity
    and document_identity=source_identity and released_at is null) then
    return jsonb_build_object('status','conflict');
  end if;
  select entry_id into entry from public.accounting_document_expense_posts where entity_key=p_entity and document_identity=source_identity;
  if found then
    if exists(select 1 from public.accounting_document_expense_posts where entity_key=p_entity and document_id=p_document)
      then return jsonb_build_object('status','posted','entry_id',entry); end if;
    return jsonb_build_object('status','conflict');
  end if;

  select * into settings from public.accounting_opening_settings where entity_key=p_entity;
  if not found or not exists(select 1 from public.accounting_journal_entries where entity_key=p_entity and opening_batch_id is not null)
    then gate:='opening_pending';
  elsif doc.currency<>settings.functional_currency or doc.issue_date<=settings.cutoff_date
    then gate:='basis_pending';
  elsif (select blocked from public.accounting_period_events where entity_key=p_entity
    and period_start=date_trunc('month',doc.issue_date::timestamp)::date order by version desc limit 1)
    then gate:='period_blocked';
  end if;
  if p_account is null and not p_post then
    select coalesce(jsonb_agg(jsonb_build_object('code',code,'name',name) order by code),'[]'::jsonb) into allowed_accounts
    from public.accounting_chart_accounts where entity_key=p_entity and postable and account_type in ('expense','cost')
    and code not in ('5100','5300','6500','6600','6700');
    return jsonb_build_object('status','select','accounts',allowed_accounts,'date',doc.issue_date,
      'currency',doc.currency,'total',doc.total::numeric(15,2)::text,'posting_status',gate);
  end if;
  if p_account is null or not coalesce(p_mode in ('bank','payable'),false)
    or coalesce(char_length(btrim(p_evidence)),0) not between 5 and 500 then return jsonb_build_object('status','invalid'); end if;
  if gate<>'ready' then return jsonb_build_object('status',gate); end if;
  if not exists(select 1 from public.accounting_chart_accounts where entity_key=p_entity and code=p_account
    and postable and account_type in ('expense','cost') and code not in ('5100','5300','6500','6600','6700'))
    then return jsonb_build_object('status','invalid'); end if;
  contra:=case when p_mode='bank' then '1100' else '2100' end;
  select jsonb_agg(jsonb_build_object('code',code,'name',name,
    'debit',(case when code=p_account then doc.total else 0 end)::numeric(15,2)::text,
    'credit',(case when code=contra then doc.total else 0 end)::numeric(15,2)::text) order by code) into proposal
    from public.accounting_chart_accounts where entity_key=p_entity and postable and code in (p_account,contra);
  if coalesce(jsonb_array_length(proposal),0)<>2 then return jsonb_build_object('status','accounts_missing'); end if;
  if not p_post then return jsonb_build_object('status','preview','date',doc.issue_date,'currency',doc.currency,'lines',proposal); end if;
  insert into public.accounting_journal_entries(entity_key,entry_date,currency,line_count,total,posted_by)
    values(p_entity,doc.issue_date,doc.currency,2,doc.total,p_profile) returning id into entry;
  insert into public.accounting_journal_lines(entity_key,entry_id,code,debit,credit)
    select p_entity,entry,l.code,l.debit,l.credit from jsonb_to_recordset(proposal) as l(code text,debit numeric,credit numeric);
  insert into public.accounting_document_expense_posts(entity_key,document_id,document_identity,entry_id,payment_mode,evidence)
    values(p_entity,p_document,source_identity,entry,p_mode,btrim(p_evidence));
  return jsonb_build_object('status','posted','entry_id',entry);
end;
$function$;
