create table public.accounting_journal_fx (
  entity_key text not null,
  entry_id uuid primary key,
  rate_date date not null,
  rate_revision integer not null,
  original_amount numeric(15,2) not null check(original_amount>0),
  original_tax numeric(15,2) check(original_tax>=0 and original_tax<=original_amount),
  evidence text not null check(char_length(btrim(evidence)) between 5 and 500),
  foreign key(entity_key,entry_id) references public.accounting_journal_entries(entity_key,id),
  foreign key(entity_key,rate_date,rate_revision) references public.accounting_bccr_sale_rates(entity_key,effective_date,revision)
);
alter table public.accounting_journal_fx enable row level security;
revoke all on public.accounting_journal_fx from public,anon,authenticated,service_role;
grant select,insert on public.accounting_journal_fx to service_role;

CREATE OR REPLACE FUNCTION public.itbmo_checkout_sale_journal_fx(p_entity text, p_profile uuid, p_payment uuid, p_post boolean DEFAULT false, p_fx_revision integer DEFAULT NULL, p_fx_evidence text DEFAULT NULL)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  sale public.accounting_billing_sales%rowtype;
  capture public.payments%rowtype;
  settings public.accounting_opening_settings%rowtype;
  entry uuid;
  booked_date date;
  amount_crc numeric;
  tax_crc numeric;
  currency text;
  rate public.accounting_bccr_sale_rates%rowtype;
  fx jsonb;
  accounts text[];
  proposal jsonb;
  gate text := 'ready';
begin
  if p_entity is distinct from 'itbmo-cr' or p_post is null or not exists (
    select 1 from public.accounting_entity_memberships m
    join public.accounting_members a using(profile_id)
    join public.profiles p on p.id=m.profile_id
    where m.entity_key=p_entity and m.profile_id=p_profile and (not p_post or m.can_edit)
      and a.enabled and p.email_verified and p.account_status='active'
  ) then return jsonb_build_object('status','forbidden'); end if;
  if p_post then
    perform 1 from public.payments where id=p_payment for update;
    perform 1 from public.accounting_billing_sales where payment_id=p_payment for update;
  end if;
  select id into entry from public.accounting_journal_entries where entity_key=p_entity and billing_payment_id=p_payment;
  if found then return jsonb_build_object('status','posted','id',entry); end if;

  select * into sale from public.accounting_billing_sales
    where payment_id=p_payment and processing_environment='sandbox' and provider='paypal';
  if not found then return jsonb_build_object('status','missing'); end if;
  select * into capture from public.payments where id=p_payment;
  if not found or capture.provider is distinct from 'paypal' or capture.status is distinct from 'paid'
    or capture.provider_status is distinct from 'COMPLETED'
    or capture.metadata->>'paypal_env' is distinct from 'sandbox'
    or capture.metadata->>'product' is distinct from 'itbmo_premium_journey'
    or capture.provider_transaction_id is distinct from sale.capture_reference
    or nullif(btrim(sale.capture_reference),'') is null
    or capture.paid_at is distinct from sale.paid_at or capture.amount is distinct from sale.gross_amount
    or capture.currency is distinct from sale.currency or coalesce(capture.refund_amount,0)<>0
    or capture.refunded_at is not null or capture.provider_refund_id is not null
    then return jsonb_build_object('status','capture_not_verified'); end if;

  if sale.territorial_treatment is null or sale.reviewed_at is null or sale.reviewed_by is null
    or coalesce(char_length(btrim(sale.evidence_reference)),0) not between 5 and 500
    then return jsonb_build_object('status','fiscal_review_pending'); end if;

  if sale.net_amount is null or sale.vat_amount is null or sale.net_amount <= 0 or sale.vat_amount < 0
    or sale.net_amount+sale.vat_amount<>sale.gross_amount
    or sale.gross_amount >= 10000000000000
    or sale.net_amount <> trunc(sale.net_amount,2) or sale.vat_amount <> trunc(sale.vat_amount,2)
    or not coalesce((sale.territorial_treatment='domestic' and sale.document_type in ('01','04') and sale.vat_amount>0)
      or (sale.territorial_treatment='export' and sale.document_type='09' and sale.vat_amount=0),false)
    then return jsonb_build_object('status','fiscal_values_invalid'); end if;

  booked_date := (sale.paid_at at time zone 'America/Costa_Rica')::date;
  if exists (select 1 from public.accounting_journal_entries where upper(paypal_movement_reference)=upper(sale.capture_reference))
    then return jsonb_build_object('status','conflict'); end if;

  select * into settings from public.accounting_opening_settings where entity_key=p_entity;
  if sale.fiscal_status is distinct from 'accepted' or sale.document_key is null
    or nullif(btrim(sale.hacienda_response_path),'') is null then
    gate := 'fiscal_acceptance_pending';
  elsif not found or not exists (
    select 1 from public.accounting_journal_entries where entity_key=p_entity and opening_batch_id is not null
  ) then gate := 'opening_pending';
  elsif (sale.currency<>settings.functional_currency and not(sale.currency='USD' and settings.functional_currency='CRC'))
    or booked_date<=settings.cutoff_date then gate := 'outside_opening';
  elsif (select blocked from public.accounting_period_events where entity_key=p_entity
         and period_start=date_trunc('month',booked_date::timestamp)::date order by version desc limit 1)
    then gate := 'period_blocked';
  end if;
  amount_crc:=sale.gross_amount;
  tax_crc:=sale.vat_amount;
  currency:=sale.currency;
  if gate='ready' and sale.currency='USD' and settings.functional_currency='CRC' then
    if p_post then perform pg_advisory_xact_lock(hashtextextended(p_entity||':bccr-sale-rate:'||booked_date::text,0)); end if;
    select * into rate from public.accounting_bccr_sale_rates where entity_key=p_entity and effective_date=booked_date
      order by revision desc limit 1;
    if not found then return jsonb_build_object('status','fx_rate_missing','date',booked_date); end if;
    if p_post and p_fx_revision is distinct from rate.revision then return jsonb_build_object('status','fx_rate_changed'); end if;
    if p_post and coalesce(char_length(btrim(p_fx_evidence)),0) not between 5 and 500 then
      return jsonb_build_object('status','fx_evidence_needed'); end if;
    amount_crc:=round(sale.gross_amount*rate.crc_per_usd,2);
    tax_crc:=round(sale.vat_amount*rate.crc_per_usd,2);
    if amount_crc<=tax_crc or amount_crc>=10000000000000 or (sale.vat_amount>0 and tax_crc=0)
      then return jsonb_build_object('status','fx_amount_invalid'); end if;
    currency:='CRC';
    fx:=jsonb_build_object('original',sale.gross_amount::text,'original_tax',sale.vat_amount::text,
      'rate',rate.crc_per_usd::text,'revision',rate.revision,'date',booked_date);
  end if;
  accounts := case when tax_crc>0 then array['1110','4100','2200'] else array['1110','4100'] end;
  select jsonb_agg(jsonb_build_object('code',code,'name',name,
    'debit',(case when code='1110' then amount_crc else 0 end)::numeric(15,2)::text,
    'credit',(case code when '4100' then amount_crc-tax_crc when '2200' then tax_crc else 0 end)::numeric(15,2)::text)
    order by code) into proposal
    from public.accounting_chart_accounts where entity_key=p_entity and postable and code=any(accounts);
  if coalesce(jsonb_array_length(proposal),0) <> cardinality(accounts)
    then return jsonb_build_object('status','accounts_missing'); end if;

  if not p_post then
    return jsonb_build_object('status','preview','reference',sale.capture_reference,'date',booked_date,
      'currency',currency,'lines',proposal,'posting_status',gate,'fx',fx);
  end if;
  if gate <> 'ready' then return jsonb_build_object('status',gate); end if;

  insert into public.accounting_journal_entries(entity_key,entry_date,currency,line_count,total,posted_by,
    billing_payment_id,billing_capture_reference,source_rule,source_evidence)
  values(p_entity,booked_date,currency,cardinality(accounts),amount_crc,p_profile,
    sale.payment_id,sale.capture_reference,'paypal_itinerary_sale_v1',sale.document_key)
  on conflict do nothing returning id into entry;
  if not found then
    select id into entry from public.accounting_journal_entries where entity_key=p_entity and billing_payment_id=p_payment;
    if not found then return jsonb_build_object('status','conflict'); end if;
    return jsonb_build_object('status','posted','id',entry);
  end if;
  insert into public.accounting_journal_lines(entity_key,entry_id,code,debit,credit)
    select p_entity,entry,l.code,l.debit,l.credit from jsonb_to_recordset(proposal) as l(code text,debit numeric,credit numeric);
  if fx is not null then
    insert into public.accounting_journal_fx(entity_key,entry_id,rate_date,rate_revision,original_amount,original_tax,evidence)
      values(p_entity,entry,booked_date,rate.revision,sale.gross_amount,sale.vat_amount,btrim(p_fx_evidence));
  end if;
  return jsonb_build_object('status','posted','id',entry);
end;
$function$;

CREATE OR REPLACE FUNCTION public.itbmo_checkout_fee_journal(p_entity text, p_profile uuid, p_payment uuid, p_post boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  sale public.accounting_journal_entries%rowtype;
  movement public.accounting_paypal_movements%rowtype;
  entry uuid;
  fee numeric;
  book_fee numeric;
  original public.accounting_journal_fx%rowtype;
  rate numeric;
  proposal jsonb;
  gate text := 'ready';
begin
  if p_entity is distinct from 'itbmo-cr' or p_post is null or not exists (
    select 1 from public.accounting_entity_memberships m
    join public.accounting_members a using (profile_id)
    join public.profiles p on p.id=m.profile_id
    where m.entity_key=p_entity and m.profile_id=p_profile and (not p_post or m.can_edit)
      and a.enabled and p.email_verified and p.account_status='active'
  ) then return jsonb_build_object('status','forbidden'); end if;

  select * into sale from public.accounting_journal_entries
    where entity_key=p_entity and billing_payment_id=p_payment;
  if not found then return jsonb_build_object('status','sale_pending'); end if;
  select id into entry from public.accounting_journal_entries
    where entity_key=p_entity and fee_sale_entry_id=sale.id;
  if found then return jsonb_build_object('status','posted','id',entry); end if;

  select * into movement from public.accounting_paypal_movements
    where reference=sale.billing_capture_reference;
  if not found then return jsonb_build_object('status','movement_missing'); end if;
  if movement.event_code not in ('T0000','T0005','T0006','T0007','T0011','T0019','T0022','T0023')
    or movement.fee_amount>0 or movement.net_amount<0
    then return jsonb_build_object('status','fee_ineligible'); end if;
  select * into original from public.accounting_journal_fx where entity_key=p_entity and entry_id=sale.id;
  if movement.movement_date<>sale.entry_date or movement.currency<>coalesce((case when original.entry_id is not null then 'USD' end),sale.currency)
    or movement.gross_amount<>coalesce(original.original_amount,sale.total) or movement.gross_amount+movement.fee_amount<>movement.net_amount
    or movement.fee_amount<>trunc(movement.fee_amount,2)
    then return jsonb_build_object('status','fee_mismatch'); end if;
  if movement.fee_amount=0 then return jsonb_build_object('status','no_fee'); end if;

  fee := -movement.fee_amount;
  book_fee:=fee;
  if original.entry_id is not null then
    select crc_per_usd into strict rate from public.accounting_bccr_sale_rates where entity_key=p_entity
      and effective_date=original.rate_date and revision=original.rate_revision;
    book_fee:=round(fee*rate,2);
    if book_fee<=0 or book_fee>=10000000000000 then return jsonb_build_object('status','fx_amount_invalid'); end if;
  end if;
  select jsonb_agg(jsonb_build_object('code',code,'name',name,
    'debit',(case when code='5100' then book_fee else 0 end)::numeric(15,2)::text,
    'credit',(case when code='1110' then book_fee else 0 end)::numeric(15,2)::text) order by code)
  into proposal from public.accounting_chart_accounts where entity_key=p_entity and postable and code in ('1110','5100');
  if coalesce(jsonb_array_length(proposal),0)<>2 then return jsonb_build_object('status','accounts_missing'); end if;
  if (select blocked from public.accounting_period_events where entity_key=p_entity
      and period_start=date_trunc('month',sale.entry_date::timestamp)::date order by version desc limit 1)
    then gate := 'period_blocked'; end if;

  if not p_post then
    return jsonb_build_object('status','preview','posting_status',gate,'date',sale.entry_date,'currency',sale.currency,
      'reference',movement.reference,'sale_id',sale.id,'gross',movement.gross_amount::text,'fee',fee::numeric(15,2)::text,'movement_currency',movement.currency,
      'net',movement.net_amount::numeric(15,2)::text,'lines',proposal,'fx',case when rate is not null then jsonb_build_object('original',fee::text,'rate',rate::text,'revision',original.rate_revision,'date',original.rate_date) end);
  end if;
  if gate<>'ready' then return jsonb_build_object('status',gate); end if;

  insert into public.accounting_journal_entries
    (entity_key,entry_date,currency,line_count,total,posted_by,fee_sale_entry_id,fee_paypal_reference)
  values(p_entity,sale.entry_date,sale.currency,2,book_fee,p_profile,sale.id,movement.reference)
  on conflict do nothing returning id into entry;
  if not found then
    select id into entry from public.accounting_journal_entries
      where entity_key=p_entity and fee_sale_entry_id=sale.id and fee_paypal_reference=movement.reference;
    if not found then return jsonb_build_object('status','conflict'); end if;
    return jsonb_build_object('status','posted','id',entry);
  end if;
  insert into public.accounting_journal_lines(entity_key,entry_id,code,debit,credit)
    select p_entity,entry,l.code,l.debit,l.credit from jsonb_to_recordset(proposal) as l(code text,debit numeric,credit numeric);
  if original.entry_id is not null then
    insert into public.accounting_journal_fx(entity_key,entry_id,rate_date,rate_revision,original_amount,evidence)
      values(p_entity,entry,original.rate_date,original.rate_revision,fee,original.evidence);
  end if;
  return jsonb_build_object('status','posted','id',entry);
end;
$function$;

CREATE OR REPLACE FUNCTION public.itbmo_document_expense_fx(p_entity text, p_profile uuid, p_document uuid, p_post boolean DEFAULT false, p_account text DEFAULT NULL::text, p_mode text DEFAULT NULL::text, p_evidence text DEFAULT NULL::text, p_fx_revision integer DEFAULT NULL)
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
  book_total numeric;
  currency text;
  rate public.accounting_bccr_sale_rates%rowtype;
  fx jsonb;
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
  elsif (doc.currency<>settings.functional_currency and not(doc.currency='USD' and settings.functional_currency='CRC')) or doc.issue_date<=settings.cutoff_date
    then gate:='basis_pending';
  elsif (select blocked from public.accounting_period_events where entity_key=p_entity
    and period_start=date_trunc('month',doc.issue_date::timestamp)::date order by version desc limit 1)
    then gate:='period_blocked';
  end if;
  book_total:=doc.total;
  currency:=doc.currency;
  if gate='ready' and doc.currency='USD' and settings.functional_currency='CRC' then
    if p_post then perform pg_advisory_xact_lock(hashtextextended(p_entity||':bccr-sale-rate:'||doc.issue_date::text,0)); end if;
    select * into rate from public.accounting_bccr_sale_rates where entity_key=p_entity and effective_date=doc.issue_date
      order by revision desc limit 1;
    if not found then return jsonb_build_object('status','fx_rate_missing','date',doc.issue_date); end if;
    if p_post and p_fx_revision is distinct from rate.revision then return jsonb_build_object('status','fx_rate_changed'); end if;
    if p_account is not null and p_mode<>'bank' then return jsonb_build_object('status','fx_payable_pending'); end if;
    book_total:=round(doc.total*rate.crc_per_usd,2);
    if book_total<=0 or book_total>=10000000000000 then return jsonb_build_object('status','fx_amount_invalid'); end if;
    currency:='CRC';
    fx:=jsonb_build_object('original',doc.total::text,'rate',rate.crc_per_usd::text,'revision',rate.revision,'date',doc.issue_date);
  end if;
  if p_account is null and not p_post then
    select coalesce(jsonb_agg(jsonb_build_object('code',code,'name',name) order by code),'[]'::jsonb) into allowed_accounts
    from public.accounting_chart_accounts where entity_key=p_entity and postable and account_type in ('expense','cost')
    and code not in ('5100','5300','6500','6600','6700');
    return jsonb_build_object('status','select','accounts',allowed_accounts,'date',doc.issue_date,
      'currency',currency,'total',book_total::numeric(15,2)::text,'posting_status',gate,'fx',fx);
  end if;
  if p_account is null or not coalesce(p_mode in ('bank','payable'),false)
    or coalesce(char_length(btrim(p_evidence)),0) not between 5 and 500 then return jsonb_build_object('status','invalid'); end if;
  if gate<>'ready' then return jsonb_build_object('status',gate); end if;
  if not exists(select 1 from public.accounting_chart_accounts where entity_key=p_entity and code=p_account
    and postable and account_type in ('expense','cost') and code not in ('5100','5300','6500','6600','6700'))
    then return jsonb_build_object('status','invalid'); end if;
  contra:=case when p_mode='bank' then '1100' else '2100' end;
  select jsonb_agg(jsonb_build_object('code',code,'name',name,
    'debit',(case when code=p_account then book_total else 0 end)::numeric(15,2)::text,
    'credit',(case when code=contra then book_total else 0 end)::numeric(15,2)::text) order by code) into proposal
    from public.accounting_chart_accounts where entity_key=p_entity and postable and code in (p_account,contra);
  if coalesce(jsonb_array_length(proposal),0)<>2 then return jsonb_build_object('status','accounts_missing'); end if;
  if not p_post then return jsonb_build_object('status','preview','date',doc.issue_date,'currency',currency,'lines',proposal,'fx',fx); end if;
  insert into public.accounting_journal_entries(entity_key,entry_date,currency,line_count,total,posted_by)
    values(p_entity,doc.issue_date,currency,2,book_total,p_profile) returning id into entry;
  insert into public.accounting_journal_lines(entity_key,entry_id,code,debit,credit)
    select p_entity,entry,l.code,l.debit,l.credit from jsonb_to_recordset(proposal) as l(code text,debit numeric,credit numeric);
  insert into public.accounting_document_expense_posts(entity_key,document_id,document_identity,entry_id,payment_mode,evidence)
    values(p_entity,p_document,source_identity,entry,p_mode,btrim(p_evidence));
  if fx is not null then
    insert into public.accounting_journal_fx(entity_key,entry_id,rate_date,rate_revision,original_amount,original_tax,evidence)
      values(p_entity,entry,doc.issue_date,rate.revision,doc.total,doc.tax,btrim(p_evidence));
  end if;
  return jsonb_build_object('status','posted','entry_id',entry);
end;
$function$;

revoke all on function public.itbmo_checkout_sale_journal_fx(text,uuid,uuid,boolean,integer,text) from public,anon,authenticated;
grant execute on function public.itbmo_checkout_sale_journal_fx(text,uuid,uuid,boolean,integer,text) to service_role;
revoke all on function public.itbmo_document_expense_fx(text,uuid,uuid,boolean,text,text,text,integer) from public,anon,authenticated;
grant execute on function public.itbmo_document_expense_fx(text,uuid,uuid,boolean,text,text,text,integer) to service_role;

create or replace function public.itbmo_checkout_sale_journal(p_entity text,p_profile uuid,p_payment uuid,p_post boolean default false)
returns jsonb language sql security invoker set search_path='' as $$
  select public.itbmo_checkout_sale_journal_fx(p_entity,p_profile,p_payment,p_post);
$$;
create or replace function public.itbmo_document_expense(p_entity text,p_profile uuid,p_document uuid,p_post boolean default false,
  p_account text default null,p_mode text default null,p_evidence text default null)
returns jsonb language sql security invoker set search_path='' as $$
  select public.itbmo_document_expense_fx(p_entity,p_profile,p_document,p_post,p_account,p_mode,p_evidence);
$$;

CREATE OR REPLACE FUNCTION public.itbmo_checkout_refund_journal(p_entity text, p_profile uuid, p_payment uuid, p_reference text DEFAULT NULL::text, p_post boolean DEFAULT false, p_key text DEFAULT NULL::text, p_note_date date DEFAULT NULL::date, p_base numeric DEFAULT NULL::numeric, p_vat numeric DEFAULT NULL::numeric, p_evidence text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  sale public.accounting_journal_entries%rowtype;
  movement public.accounting_paypal_movements%rowtype;
  entry uuid;
  history jsonb;
  original_base numeric;
  original_vat numeric;
  already_base numeric;
  already_vat numeric;
  already_fees numeric;
  refunded numeric;
  original_fee numeric;
  base numeric := p_base;
  vat numeric := p_vat;
  gross numeric;
  proposal jsonb;
  accounts text[];
  gate text := 'ready';
begin
  if p_entity is distinct from 'itbmo-cr' or p_post is null or not exists (
    select 1 from public.accounting_entity_memberships m join public.accounting_members a using(profile_id)
    join public.profiles p on p.id=m.profile_id
    where m.entity_key=p_entity and m.profile_id=p_profile and (not p_post or m.can_edit)
      and a.enabled and p.email_verified and p.account_status='active'
  ) then return jsonb_build_object('status','forbidden'); end if;
  select * into sale from public.accounting_journal_entries
    where entity_key=p_entity and billing_payment_id=p_payment;
  if not found then return jsonb_build_object('status','sale_pending'); end if;
  if exists(select 1 from public.accounting_journal_fx where entity_key=p_entity and entry_id=sale.id) then
    return jsonb_build_object('status','fx_refund_pending'); end if;
  if p_post then perform pg_advisory_xact_lock(hashtextextended(sale.id::text||':refund',0)); end if;
  if p_reference is null and not p_post then
    select coalesce(jsonb_agg(jsonb_build_object('id',j.id,'reference',j.refund_paypal_reference,'date',j.entry_date,
      'gross',j.total::text,'credit_note',j.refund_credit_note_key,'evidence',j.refund_acceptance_evidence,
      'posted_at',j.posted_at) order by j.entry_date,j.id),'[]'::jsonb), coalesce(sum(j.total),0) into history,refunded
      from public.accounting_journal_entries j where j.entity_key=p_entity and j.refund_sale_entry_id=sale.id;
    return jsonb_build_object('status','history','history',history,'currency',sale.currency,
      'gross',sale.total::text,'refunded',refunded::numeric(18,2)::text,'remaining',(sale.total-refunded)::text,
      'original_key',sale.source_evidence);
  end if;
  if p_reference is null or p_reference !~ '^[A-Za-z0-9-]{1,64}$' then
    return jsonb_build_object('status','invalid'); end if;
  select id into entry from public.accounting_journal_entries where entity_key=p_entity
    and refund_sale_entry_id=sale.id and refund_paypal_reference=p_reference;
  if found then return jsonb_build_object('status','posted','id',entry); end if;
  select * into movement from public.accounting_paypal_movements where reference=p_reference;
  if not found then return jsonb_build_object('status','refund_movement_missing'); end if;
  if movement.event_code<>'T1107' or movement.parent_reference is distinct from sale.billing_capture_reference
    or movement.currency<>sale.currency or movement.movement_date<sale.entry_date or movement.gross_amount>=0
    or movement.fee_amount<0 or movement.net_amount>=0
    or movement.net_amount <> movement.gross_amount+movement.fee_amount
    or movement.gross_amount<>trunc(movement.gross_amount,2) or movement.fee_amount<>trunc(movement.fee_amount,2)
    then return jsonb_build_object('status','refund_mismatch'); end if;

  gross := -movement.gross_amount;
  select coalesce(sum(credit) filter(where code='4100'),0),coalesce(sum(credit) filter(where code='2200'),0)
    into original_base,original_vat from public.accounting_journal_lines
    where entity_key=p_entity and entry_id=sale.id;
  select coalesce(sum(l.debit) filter(where l.code='4300'),0),coalesce(sum(l.debit) filter(where l.code='2200'),0),
    coalesce(sum(l.credit) filter(where l.code='5100'),0)
    into already_base,already_vat,already_fees from public.accounting_journal_entries j
    join public.accounting_journal_lines l on l.entity_key=j.entity_key and l.entry_id=j.id
    where j.entity_key=p_entity and j.refund_sale_entry_id=sale.id;

  if gross>sale.total-already_base-already_vat then return jsonb_build_object('status','refund_limit'); end if;
  if movement.fee_amount>0 then
    select total into original_fee from public.accounting_journal_entries where entity_key=p_entity and fee_sale_entry_id=sale.id;
    if not found or movement.fee_amount+already_fees>original_fee then return jsonb_build_object('status','refund_fee_pending'); end if;
  end if;
  if p_key is null and not p_post then
    return jsonb_build_object('status','refund_evidence_needed','date',movement.movement_date,'currency',sale.currency,
      'gross',gross::numeric(15,2)::text,'fee',movement.fee_amount::numeric(15,2)::text,
      'net',(-movement.net_amount)::numeric(15,2)::text,'original_key',sale.source_evidence);
  end if;
  if p_key is null or p_key !~ '^[0-9]{50}$' or substring(p_key from 30 for 2)<>'03' or p_key=sale.source_evidence
    or p_note_date is distinct from movement.movement_date
    or coalesce(char_length(btrim(p_evidence)),0) not between 5 and 500
    or base is null or vat is null or base<0 or vat<0 or base<>trunc(base,2) or vat<>trunc(vat,2) or base+vat<>gross
    then return jsonb_build_object('status','refund_evidence_invalid'); end if;
  if base>original_base-already_base or vat>original_vat-already_vat then
    return jsonb_build_object('status','refund_limit'); end if;
  if exists(select 1 from public.accounting_journal_entries where refund_credit_note_key=p_key)
    then return jsonb_build_object('status','conflict'); end if;

  accounts := array['1110'];
  if base>0 then accounts := array_append(accounts,'4300'); end if;
  if vat>0 then accounts := array_append(accounts,'2200'); end if;
  if movement.fee_amount>0 then accounts := array_append(accounts,'5100'); end if;
  select jsonb_agg(jsonb_build_object('code',code,'name',name,
    'debit',(case code when '4300' then base when '2200' then vat else 0 end)::numeric(15,2)::text,
    'credit',(case code when '1110' then -movement.net_amount when '5100' then movement.fee_amount else 0 end)::numeric(15,2)::text)
    order by code) into proposal from public.accounting_chart_accounts where entity_key=p_entity and code=any(accounts) and postable;
  if coalesce(jsonb_array_length(proposal),0)<>cardinality(accounts)
    then return jsonb_build_object('status','accounts_missing'); end if;
  if (select blocked from public.accounting_period_events where entity_key=p_entity
    and period_start=date_trunc('month',movement.movement_date::timestamp)::date order by version desc limit 1)
    then gate := 'period_blocked'; end if;
  if not p_post then
    return jsonb_build_object('status','preview','posting_status',gate,'date',movement.movement_date,
      'currency',sale.currency,'lines',proposal,'remaining_after',(sale.total-already_base-already_vat-gross)::text);
  end if;
  if gate<>'ready' then return jsonb_build_object('status',gate); end if;

  insert into public.accounting_journal_entries(entity_key,entry_date,currency,line_count,total,posted_by,
    refund_sale_entry_id,refund_paypal_reference,refund_credit_note_key,refund_acceptance_evidence)
    values(p_entity,movement.movement_date,sale.currency,cardinality(accounts),gross,p_profile,sale.id,p_reference,p_key,btrim(p_evidence))
    on conflict do nothing returning id into entry;
  if not found then return jsonb_build_object('status','conflict'); end if;
  insert into public.accounting_journal_lines(entity_key,entry_id,code,debit,credit)
    select p_entity,entry,l.code,l.debit,l.credit from jsonb_to_recordset(proposal) as l(code text,debit numeric,credit numeric);
  return jsonb_build_object('status','posted','id',entry);
end;
$function$;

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
        'fx',case when fx.entry_id is not null then jsonb_build_object('original',fx.original_amount::text,
          'original_tax',fx.original_tax::text,'rate',rate.crc_per_usd::text,'date',fx.rate_date,
          'revision',fx.rate_revision,'evidence',fx.evidence,'rate_evidence',rate.evidence) end,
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
        left join public.accounting_tax_events tax on tax.entity_key=p_entity and tax.entry_id=page.id
        left join public.accounting_journal_fx fx on fx.entity_key=p_entity and fx.entry_id=page.id
        left join public.accounting_bccr_sale_rates rate on rate.entity_key=fx.entity_key and rate.effective_date=fx.rate_date
          and rate.revision=fx.rate_revision),'[]'::jsonb))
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
