CREATE OR REPLACE FUNCTION public.itbmo_checkout_refund_journal_fx(p_entity text, p_profile uuid, p_payment uuid, p_reference text DEFAULT NULL::text, p_post boolean DEFAULT false, p_key text DEFAULT NULL::text, p_note_date date DEFAULT NULL::date, p_base numeric DEFAULT NULL::numeric, p_vat numeric DEFAULT NULL::numeric, p_evidence text DEFAULT NULL::text, p_note_rate numeric DEFAULT NULL::numeric, p_fx_revision integer DEFAULT NULL::integer)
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
  fx public.accounting_journal_fx%rowtype;
  settlement public.accounting_bccr_sale_rates%rowtype;
  original_rate numeric;
  source_currency text;
  source_gross numeric;
  source_base numeric;
  source_vat numeric;
  fee_credit numeric;
  net_credit numeric;
  book_difference numeric;
  journal_total numeric;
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
  select * into fx from public.accounting_journal_fx where entity_key=p_entity and entry_id=sale.id;
  source_currency:=case when fx.entry_id is null then sale.currency else 'USD' end;
  source_gross:=coalesce(fx.original_amount,sale.total);
  if fx.entry_id is not null then
    select rate.crc_per_usd into strict original_rate from public.accounting_bccr_sale_rates rate
      where rate.entity_key=p_entity and rate.effective_date=fx.rate_date and rate.revision=fx.rate_revision;
  end if;
  if p_post then perform pg_advisory_xact_lock(hashtextextended(sale.id::text||':refund',0)); end if;
  if p_reference is null and not p_post then
    select coalesce(jsonb_agg(jsonb_build_object('id',j.id,'reference',j.refund_paypal_reference,'date',j.entry_date,
      'gross',coalesce(rf.original_amount,j.total)::text,'credit_note',j.refund_credit_note_key,'evidence',j.refund_acceptance_evidence,
      'posted_at',j.posted_at) order by j.entry_date,j.id),'[]'::jsonb), coalesce(sum(coalesce(rf.original_amount,j.total)),0) into history,refunded
      from public.accounting_journal_entries j left join public.accounting_journal_fx rf on rf.entry_id=j.id
      where j.entity_key=p_entity and j.refund_sale_entry_id=sale.id;
    return jsonb_build_object('status','history','history',history,'currency',source_currency,
      'gross',source_gross::text,'refunded',refunded::numeric(18,2)::text,'remaining',(source_gross-refunded)::text,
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
    or movement.currency<>source_currency or movement.movement_date<sale.entry_date or movement.gross_amount>=0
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

  if fx.entry_id is not null then
    source_base:=fx.original_amount-fx.original_tax;
    source_vat:=fx.original_tax;
    select coalesce(sum(rf.original_amount-rf.original_tax),0),coalesce(sum(rf.original_tax),0),coalesce(sum(rm.fee_amount),0)
      into already_base,already_vat,already_fees
      from public.accounting_journal_entries jr
      join public.accounting_journal_fx rf on rf.entry_id=jr.id
      join public.accounting_paypal_movements rm on rm.reference=jr.refund_paypal_reference
      where jr.entity_key=p_entity and jr.refund_sale_entry_id=sale.id;
  else
    source_base:=original_base;
    source_vat:=original_vat;
  end if;
  if gross>source_gross-already_base-already_vat then return jsonb_build_object('status','refund_limit'); end if;
  if movement.fee_amount>0 then
    select coalesce(rf.original_amount,j.total) into original_fee from public.accounting_journal_entries j
      left join public.accounting_journal_fx rf on rf.entry_id=j.id
      where j.entity_key=p_entity and j.fee_sale_entry_id=sale.id;
    if not found or movement.fee_amount+already_fees>original_fee then return jsonb_build_object('status','refund_fee_pending'); end if;
  end if;
  if p_key is null and not p_post then
    return jsonb_build_object('status','refund_evidence_needed','date',movement.movement_date,'currency',source_currency,'original_rate',original_rate::text,
      'gross',gross::numeric(15,2)::text,'fee',movement.fee_amount::numeric(15,2)::text,
      'net',(-movement.net_amount)::numeric(15,2)::text,'original_key',sale.source_evidence);
  end if;
  if p_key is null or p_key !~ '^[0-9]{50}$' or substring(p_key from 30 for 2)<>'03' or p_key=sale.source_evidence
    or p_note_date is distinct from movement.movement_date
    or coalesce(char_length(btrim(p_evidence)),0) not between 5 and 500
    or base is null or vat is null or base<0 or vat<0 or base<>trunc(base,2) or vat<>trunc(vat,2) or base+vat<>gross
    then return jsonb_build_object('status','refund_evidence_invalid'); end if;
  if base>source_base-already_base or vat>source_vat-already_vat then
    return jsonb_build_object('status','refund_limit'); end if;
  if exists(select 1 from public.accounting_journal_entries where refund_credit_note_key=p_key)
    then return jsonb_build_object('status','conflict'); end if;

  fee_credit:=movement.fee_amount;
  net_credit:=-movement.net_amount;
  if fx.entry_id is not null then
    if p_note_rate is distinct from original_rate then return jsonb_build_object('status','fx_note_rate_mismatch'); end if;
    if p_post then perform pg_advisory_xact_lock(hashtextextended(p_entity||':bccr-sale-rate:'||movement.movement_date::text,0)); end if;
    select * into settlement from public.accounting_bccr_sale_rates s
      where s.entity_key=p_entity and s.effective_date=movement.movement_date order by s.revision desc limit 1;
    if not found then return jsonb_build_object('status','fx_rate_missing','date',movement.movement_date); end if;
    if p_post and p_fx_revision is distinct from settlement.revision then return jsonb_build_object('status','fx_rate_changed'); end if;
    if already_base+base=source_base then
      base:=original_base-round(already_base*original_rate,2);
    else
      base:=round((already_base+base)*original_rate,2)-round(already_base*original_rate,2);
    end if;
    if already_vat+vat=source_vat then
      vat:=original_vat-round(already_vat*original_rate,2);
    else
      vat:=round((already_vat+vat)*original_rate,2)-round(already_vat*original_rate,2);
    end if;
    net_credit:=round(-movement.net_amount*settlement.crc_per_usd,2);
    fee_credit:=round((already_fees+movement.fee_amount)*original_rate,2)-round(already_fees*original_rate,2);
    if base<0 or vat<0 or base+vat<=0 or net_credit<=0 or (movement.fee_amount>0 and fee_credit<=0)
      then return jsonb_build_object('status','fx_amount_invalid'); end if;
  end if;
  book_difference:=net_credit+fee_credit-base-vat;
  journal_total:=greatest(net_credit+fee_credit,base+vat);
  if journal_total>=10000000000000 then return jsonb_build_object('status','fx_amount_invalid'); end if;
  accounts := array['1110'];
  if base>0 then accounts := array_append(accounts,'4300'); end if;
  if vat>0 then accounts := array_append(accounts,'2200'); end if;
  if fee_credit>0 then accounts := array_append(accounts,'5100'); end if;
  if book_difference>0 then accounts:=array_append(accounts,'6600'); end if;
  if book_difference<0 then accounts:=array_append(accounts,'4400'); end if;
  select jsonb_agg(jsonb_build_object('code',code,'name',name,
    'debit',(case code when '4300' then base when '2200' then vat when '6600' then book_difference else 0 end)::numeric(15,2)::text,
    'credit',(case code when '1110' then net_credit when '5100' then fee_credit when '4400' then -book_difference else 0 end)::numeric(15,2)::text)
    order by code) into proposal from public.accounting_chart_accounts where entity_key=p_entity and code=any(accounts) and postable;
  if coalesce(jsonb_array_length(proposal),0)<>cardinality(accounts)
    then return jsonb_build_object('status','accounts_missing'); end if;
  if (select blocked from public.accounting_period_events where entity_key=p_entity
    and period_start=date_trunc('month',movement.movement_date::timestamp)::date order by version desc limit 1)
    then gate := 'period_blocked'; end if;
  if not p_post then
    return jsonb_build_object('status','preview','posting_status',gate,'date',movement.movement_date,
      'currency',sale.currency,'lines',proposal,'remaining_currency',source_currency,
      'remaining_after',(source_gross-already_base-already_vat-gross)::text,
      'fx',case when fx.entry_id is not null then jsonb_build_object('original',gross::text,'original_tax',p_vat::text,
        'rate',settlement.crc_per_usd::text,'date',settlement.effective_date,'revision',settlement.revision) end);
  end if;
  if gate<>'ready' then return jsonb_build_object('status',gate); end if;

  insert into public.accounting_journal_entries(entity_key,entry_date,currency,line_count,total,posted_by,
    refund_sale_entry_id,refund_paypal_reference,refund_credit_note_key,refund_acceptance_evidence)
    values(p_entity,movement.movement_date,sale.currency,cardinality(accounts),journal_total,p_profile,sale.id,p_reference,p_key,btrim(p_evidence))
    on conflict do nothing returning id into entry;
  if not found then return jsonb_build_object('status','conflict'); end if;
  insert into public.accounting_journal_lines(entity_key,entry_id,code,debit,credit)
    select p_entity,entry,l.code,l.debit,l.credit from jsonb_to_recordset(proposal) as l(code text,debit numeric,credit numeric);
  if fx.entry_id is not null then
    insert into public.accounting_journal_fx(entity_key,entry_id,rate_date,rate_revision,original_amount,original_tax,evidence)
      values(p_entity,entry,settlement.effective_date,settlement.revision,gross,p_vat,btrim(p_evidence));
  end if;
  return jsonb_build_object('status','posted','id',entry);
end;
$function$
;
revoke all on function public.itbmo_checkout_refund_journal_fx(text,uuid,uuid,text,boolean,text,date,numeric,numeric,text,numeric,integer) from public,anon,authenticated;
grant execute on function public.itbmo_checkout_refund_journal_fx(text,uuid,uuid,text,boolean,text,date,numeric,numeric,text,numeric,integer) to service_role;

create or replace function public.itbmo_checkout_refund_journal(p_entity text,p_profile uuid,p_payment uuid,p_reference text default null,p_post boolean default false,p_key text default null,p_note_date date default null,p_base numeric default null,p_vat numeric default null,p_evidence text default null)
returns jsonb language sql set search_path to '' as $$
  select public.itbmo_checkout_refund_journal_fx(p_entity,p_profile,p_payment,p_reference,p_post,p_key,p_note_date,p_base,p_vat,p_evidence)
$$;