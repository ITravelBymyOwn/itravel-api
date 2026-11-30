alter table public.accounting_paypal_movements add column parent_reference text
  check (parent_reference is null or parent_reference ~ '^[A-Za-z0-9-]{1,64}$');

create function public.itbmo_enrich_paypal_refund_reference() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if new.event_code = 'T1107' and new.parent_reference is not null then
    update public.accounting_paypal_movements m set parent_reference=new.parent_reference
    where m.reference=new.reference and m.parent_reference is null
      and (m.event_code,m.movement_date,m.currency,m.gross_amount,m.fee_amount,m.net_amount)
        = (new.event_code,new.movement_date,new.currency,new.gross_amount,new.fee_amount,new.net_amount);
  end if;
  return new;
end;
$$;
revoke all on function public.itbmo_enrich_paypal_refund_reference() from public,anon,authenticated;
create trigger accounting_paypal_enrich_refund before insert on public.accounting_paypal_movements
for each row execute function public.itbmo_enrich_paypal_refund_reference();

alter table public.accounting_journal_entries
  add column refund_sale_entry_id uuid,
  add column refund_paypal_reference text unique references public.accounting_paypal_movements(reference),
  add column refund_credit_note_key text unique,
  add column refund_acceptance_evidence text,
  add foreign key (entity_key,refund_sale_entry_id) references public.accounting_journal_entries(entity_key,id),
  add constraint accounting_journal_refund_origin check (
    (refund_sale_entry_id is null and refund_paypal_reference is null and refund_credit_note_key is null and refund_acceptance_evidence is null)
    or (refund_sale_entry_id is not null and refund_sale_entry_id<>id and refund_paypal_reference is not null
      and refund_credit_note_key is not null and refund_credit_note_key ~ '^[0-9]{50}$'
      and refund_acceptance_evidence is not null and char_length(btrim(refund_acceptance_evidence)) between 5 and 500
      and opening_batch_id is null and billing_payment_id is null and affiliate_document_id is null and fee_sale_entry_id is null)
  );
create index accounting_journal_refunds_by_sale on public.accounting_journal_entries(entity_key,refund_sale_entry_id)
  where refund_sale_entry_id is not null;

create function public.itbmo_checkout_refund_journal(
  p_entity text,p_profile uuid,p_payment uuid,p_reference text default null,p_post boolean default false,
  p_key text default null,p_note_date date default null,p_base numeric default null,p_vat numeric default null,p_evidence text default null
) returns jsonb
language plpgsql security invoker set search_path = '' as $$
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
$$;
revoke all on function public.itbmo_checkout_refund_journal(text,uuid,uuid,text,boolean,text,date,numeric,numeric,text) from public,anon,authenticated;
grant execute on function public.itbmo_checkout_refund_journal(text,uuid,uuid,text,boolean,text,date,numeric,numeric,text) to service_role;
