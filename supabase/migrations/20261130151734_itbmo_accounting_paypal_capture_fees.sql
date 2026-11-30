alter table public.accounting_journal_entries
  add column fee_sale_entry_id uuid unique,
  add column fee_paypal_reference text unique references public.accounting_paypal_movements(reference),
  add foreign key (entity_key, fee_sale_entry_id) references public.accounting_journal_entries(entity_key,id),
  add constraint accounting_journal_fee_origin check (
    (fee_sale_entry_id is null and fee_paypal_reference is null)
    or (fee_sale_entry_id is not null and fee_paypal_reference is not null and fee_sale_entry_id <> id
      and opening_batch_id is null and billing_payment_id is null and affiliate_document_id is null
      and line_count=2)
  );

create function public.itbmo_checkout_fee_journal(
  p_entity text, p_profile uuid, p_payment uuid, p_post boolean default false
) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  sale public.accounting_journal_entries%rowtype;
  movement public.accounting_paypal_movements%rowtype;
  entry uuid;
  fee numeric;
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
  if movement.movement_date<>sale.entry_date or movement.currency<>sale.currency
    or movement.gross_amount<>sale.total or movement.gross_amount+movement.fee_amount<>movement.net_amount
    or movement.fee_amount<>trunc(movement.fee_amount,2)
    then return jsonb_build_object('status','fee_mismatch'); end if;
  if movement.fee_amount=0 then return jsonb_build_object('status','no_fee'); end if;

  fee := -movement.fee_amount;
  select jsonb_agg(jsonb_build_object('code',code,'name',name,
    'debit',(case when code='5100' then fee else 0 end)::numeric(15,2)::text,
    'credit',(case when code='1110' then fee else 0 end)::numeric(15,2)::text) order by code)
  into proposal from public.accounting_chart_accounts where entity_key=p_entity and postable and code in ('1110','5100');
  if coalesce(jsonb_array_length(proposal),0)<>2 then return jsonb_build_object('status','accounts_missing'); end if;
  if (select blocked from public.accounting_period_events where entity_key=p_entity
      and period_start=date_trunc('month',sale.entry_date::timestamp)::date order by version desc limit 1)
    then gate := 'period_blocked'; end if;

  if not p_post then
    return jsonb_build_object('status','preview','posting_status',gate,'date',sale.entry_date,'currency',sale.currency,
      'reference',movement.reference,'sale_id',sale.id,'gross',sale.total::text,'fee',fee::numeric(15,2)::text,
      'net',movement.net_amount::numeric(15,2)::text,'lines',proposal);
  end if;
  if gate<>'ready' then return jsonb_build_object('status',gate); end if;

  insert into public.accounting_journal_entries
    (entity_key,entry_date,currency,line_count,total,posted_by,fee_sale_entry_id,fee_paypal_reference)
  values(p_entity,sale.entry_date,sale.currency,2,fee,p_profile,sale.id,movement.reference)
  on conflict do nothing returning id into entry;
  if not found then
    select id into entry from public.accounting_journal_entries
      where entity_key=p_entity and fee_sale_entry_id=sale.id and fee_paypal_reference=movement.reference;
    if not found then return jsonb_build_object('status','conflict'); end if;
    return jsonb_build_object('status','posted','id',entry);
  end if;
  insert into public.accounting_journal_lines(entity_key,entry_id,code,debit,credit)
    select p_entity,entry,l.code,l.debit,l.credit from jsonb_to_recordset(proposal) as l(code text,debit numeric,credit numeric);
  return jsonb_build_object('status','posted','id',entry);
end;
$$;
revoke all on function public.itbmo_checkout_fee_journal(text,uuid,uuid,boolean) from public, anon, authenticated;
grant execute on function public.itbmo_checkout_fee_journal(text,uuid,uuid,boolean) to service_role;
