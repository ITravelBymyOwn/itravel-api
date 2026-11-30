alter table public.accounting_journal_entries
  add column billing_payment_id uuid unique references public.accounting_billing_sales(payment_id),
  add column billing_capture_reference text,
  drop constraint accounting_journal_affiliate_origin,
  add constraint accounting_journal_source_origin check (
    (affiliate_document_id is null and paypal_movement_reference is null and billing_payment_id is null
      and billing_capture_reference is null and source_rule is null and source_evidence is null)
    or (opening_batch_id is null and source_rule is not null and source_evidence is not null
      and char_length(btrim(source_evidence)) between 5 and 500 and (
        (affiliate_document_id is not null and paypal_movement_reference is not null
          and billing_payment_id is null and billing_capture_reference is null)
        or (affiliate_document_id is null and paypal_movement_reference is null
          and billing_payment_id is not null and billing_capture_reference is not null)
      ))
  );

create unique index accounting_journal_paypal_origin
  on public.accounting_journal_entries (upper(coalesce(paypal_movement_reference,billing_capture_reference)))
  where paypal_movement_reference is not null or billing_capture_reference is not null;

create function public.itbmo_checkout_sale_journal(
  p_entity text, p_profile uuid, p_payment uuid, p_post boolean default false
) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  sale public.accounting_billing_sales%rowtype;
  capture public.payments%rowtype;
  settings public.accounting_opening_settings%rowtype;
  entry uuid;
  booked_date date;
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
  accounts := case when sale.vat_amount>0 then array['1110','4100','2200'] else array['1110','4100'] end;
  select jsonb_agg(jsonb_build_object('code',code,'name',name,
    'debit',(case when code='1110' then sale.gross_amount else 0 end)::numeric(15,2)::text,
    'credit',(case code when '4100' then sale.net_amount when '2200' then sale.vat_amount else 0 end)::numeric(15,2)::text)
    order by code) into proposal
    from public.accounting_chart_accounts where entity_key=p_entity and postable and code=any(accounts);
  if coalesce(jsonb_array_length(proposal),0) <> cardinality(accounts)
    then return jsonb_build_object('status','accounts_missing'); end if;

  if exists (select 1 from public.accounting_journal_entries where upper(paypal_movement_reference)=upper(sale.capture_reference))
    then return jsonb_build_object('status','conflict'); end if;

  select * into settings from public.accounting_opening_settings where entity_key=p_entity;
  if sale.fiscal_status is distinct from 'accepted' or sale.document_key is null
    or nullif(btrim(sale.hacienda_response_path),'') is null then
    gate := 'fiscal_acceptance_pending';
  elsif not found or not exists (
    select 1 from public.accounting_journal_entries where entity_key=p_entity and opening_batch_id is not null
  ) then gate := 'opening_pending';
  elsif sale.currency<>settings.functional_currency or booked_date<=settings.cutoff_date then gate := 'outside_opening';
  elsif (select blocked from public.accounting_period_events where entity_key=p_entity
         and period_start=date_trunc('month',booked_date::timestamp)::date order by version desc limit 1)
    then gate := 'period_blocked';
  end if;
  if not p_post then
    return jsonb_build_object('status','preview','reference',sale.capture_reference,'date',booked_date,
      'currency',sale.currency,'lines',proposal,'posting_status',gate);
  end if;
  if gate <> 'ready' then return jsonb_build_object('status',gate); end if;

  insert into public.accounting_journal_entries(entity_key,entry_date,currency,line_count,total,posted_by,
    billing_payment_id,billing_capture_reference,source_rule,source_evidence)
  values(p_entity,booked_date,sale.currency,cardinality(accounts),sale.gross_amount,p_profile,
    sale.payment_id,sale.capture_reference,'paypal_itinerary_sale_v1',sale.document_key)
  on conflict do nothing returning id into entry;
  if not found then
    select id into entry from public.accounting_journal_entries where entity_key=p_entity and billing_payment_id=p_payment;
    if not found then return jsonb_build_object('status','conflict'); end if;
    return jsonb_build_object('status','posted','id',entry);
  end if;
  insert into public.accounting_journal_lines(entity_key,entry_id,code,debit,credit)
    select p_entity,entry,l.code,l.debit,l.credit from jsonb_to_recordset(proposal) as l(code text,debit numeric,credit numeric);
  return jsonb_build_object('status','posted','id',entry);
end;
$$;
revoke all on function public.itbmo_checkout_sale_journal(text,uuid,uuid,boolean) from public, anon, authenticated;
grant execute on function public.itbmo_checkout_sale_journal(text,uuid,uuid,boolean) to service_role;
