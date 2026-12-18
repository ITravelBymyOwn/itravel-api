-- ITBMO Production release prerequisite, not applied automatically.
-- Run only in the approved production project llmkqdgkogscdhczshpo.
-- Existing PayPal and Tilopay payment records remain unchanged.
begin;
alter table public.payments drop constraint payments_provider_check;
alter table public.payments add constraint payments_provider_check check (provider in ('paypal','tilopay','creem'));
create unique index if not exists itbmo_one_managed_checkout on public.payments(trip_id)
  where status in ('pending','paid','refunded') and metadata->>'checkout_managed' = 'true';
-- Match the provider-identity uniqueness tested in QA; these indexes are scoped to Creem.
create unique index if not exists itbmo_creem_checkout_unique on public.payments(provider_order_id)
  where provider='creem' and provider_order_id is not null;
create unique index if not exists itbmo_creem_transaction_unique on public.payments(provider_transaction_id)
  where provider='creem' and provider_transaction_id is not null;

CREATE OR REPLACE FUNCTION public.itbmo_observe_creem_checkout_live(p_id uuid, p_checkout text, p_transaction text, p_order text, p_gross integer, p_tax integer, p_refunded integer, p_status text, p_observed_at timestamp with time zone)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  payment public.payments%rowtype;
  redemption public.promo_redemptions%rowtype;
  payout_state text;
begin
  select * into payment from public.payments where id = p_id for update;
  if not found or payment.provider <> 'creem' or payment.currency <> 'USD'
     or payment.metadata->>'provider_environment' is distinct from 'live'
     or payment.status not in ('pending','paid','refunded')
     or p_checkout is null or p_checkout !~ '^ch_[A-Za-z0-9]{1,100}$'
     or p_transaction is null or p_transaction !~ '^tran_[A-Za-z0-9]{1,100}$'
     or p_order is null or p_order !~ '^ord_[A-Za-z0-9]{1,100}$'
     or coalesce(payment.provider_order_id,p_checkout) <> p_checkout
     or coalesce(payment.provider_transaction_id,p_transaction) <> p_transaction
     or coalesce(payment.metadata->>'creem_order',p_order) <> p_order
     or p_gross is distinct from round(payment.amount * 100)::integer
     or p_tax is null or p_tax < 0 or p_tax >= p_gross
     or p_refunded is null or p_refunded not between 0 and p_gross
     or p_status is null or p_status not in ('paid','partially_refunded','refunded','chargeback')
     or (p_status = 'paid' and p_refunded <> 0)
     or (p_status = 'refunded' and p_refunded <> p_gross)
     or (p_status = 'partially_refunded' and p_refunded not between 1 and p_gross - 1)
     or p_observed_at is null then return 'review'; end if;

  if coalesce((payment.metadata->>'creem_observed_at')::timestamptz,'-infinity') >= p_observed_at
     or coalesce(payment.refund_amount,0) * 100 > p_refunded
     or payment.provider_status = 'chargeback' and p_status not in ('chargeback','refunded')
     or payment.status = 'refunded' then
    return case when payment.provider_status = 'chargeback' then 'chargeback'
      when payment.status = 'paid' then 'paid' when payment.status = 'refunded' then 'refunded'
      else 'review' end;
  end if;

  if payment.metadata->>'promo_redemption_id' is not null then
    select * into redemption from public.promo_redemptions
      where id = (payment.metadata->>'promo_redemption_id')::uuid and trip_id = payment.trip_id
        and user_id = payment.user_id and final_amount = payment.amount and currency = payment.currency
        and promo_code_id = (payment.metadata->>'promo_code_id')::uuid for update;
    if not found or redemption.status not in ('reserved','consumed') then return 'review'; end if;
    if p_status in ('paid','partially_refunded') then
      perform public.itbmo_consume_promo(redemption.id,payment.user_id,payment.trip_id);
    end if;
    payout_state := case
      when p_status = 'refunded' then 'refunded'
      when p_status in ('chargeback','partially_refunded') then 'adjustment_review'
      else 'fee_pending' end;
  end if;

  update public.payments set
    provider_order_id = p_checkout, provider_transaction_id = p_transaction,
    provider_status = p_status,
    status = case when p_status = 'refunded' then 'refunded'
      when p_status = 'chargeback' then 'pending' else 'paid' end,
    paid_at = case when p_status in ('paid','partially_refunded') then coalesce(paid_at,now()) else paid_at end,
    refund_amount = p_refunded::numeric / 100,
    refunded_at = case when p_refunded > 0 then coalesce(refunded_at,now()) else refunded_at end,
    updated_at = now(),
    metadata = metadata || jsonb_build_object('seller','creem','creem_order',p_order,
      'gross_cents',p_gross,'tax_cents',p_tax,'net_cents',p_gross - p_tax,'fee_cents',null,
      'creator_settlement',payout_state,'creem_observed_at',p_observed_at)
  where id = p_id;

  return case when p_status = 'partially_refunded' then 'paid' else p_status end;
end
$function$;

CREATE OR REPLACE FUNCTION public.itbmo_record_creem_refund_live(p_checkout text, p_transaction text, p_order text, p_refund text, p_cents integer)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  payment public.payments%rowtype;
  refunds jsonb;
  total_cents numeric;
  full_refund boolean;
begin
  if p_refund is null or p_refund !~ '^ref_[A-Za-z0-9]{1,100}$'
     or p_cents is null or p_cents <= 0 then return false; end if;

  select * into payment from public.payments
    where provider = 'creem' and provider_order_id = p_checkout
      and provider_transaction_id = p_transaction
      and metadata->>'creem_order' = p_order
      and metadata->>'provider_environment' = 'live'
      and currency = 'USD' and paid_at is not null
    for update;
  if not found or p_cents > round(payment.amount * 100) then return false; end if;

  refunds := coalesce(payment.metadata->'creem_refunds', '{}'::jsonb);
  if refunds ? p_refund then
    return (refunds->>p_refund)::integer = p_cents;
  end if;
  refunds := refunds || jsonb_build_object(p_refund, p_cents);
  select greatest(sum(value::integer), coalesce(payment.refund_amount, 0) * 100)
    into total_cents from jsonb_each_text(refunds);
  if total_cents > round(payment.amount * 100) then return false; end if;
  full_refund := total_cents = round(payment.amount * 100);

  update public.payments set
    refund_amount = total_cents / 100,
    refunded_at = coalesce(refunded_at, now()),
    updated_at = now(),
    status = case when full_refund then 'refunded' else status end,
    provider_status = case when full_refund then 'refunded'
      when provider_status = 'chargeback' then provider_status else 'partially_refunded' end,
    metadata = metadata || jsonb_build_object('creem_refunds', refunds)
      || case when metadata->>'creator_settlement' is not null then jsonb_build_object(
        'creator_settlement', case when full_refund then 'refunded' else 'adjustment_review' end
      ) else '{}'::jsonb end
  where id = payment.id;
  return true;
end
$function$;

-- Readiness is service-role only. This migration and its grants are atomic.
create or replace function public.itbmo_creem_live_ready()
returns boolean language sql stable set search_path = '' as $$
  select pg_catalog.to_regprocedure('public.itbmo_observe_creem_checkout_live(uuid,text,text,text,integer,integer,integer,text,timestamp with time zone)') is not null
    and pg_catalog.to_regprocedure('public.itbmo_record_creem_refund_live(text,text,text,text,integer)') is not null
    and pg_catalog.to_regclass('public.itbmo_one_managed_checkout') is not null
    and pg_catalog.to_regclass('public.itbmo_creem_checkout_unique') is not null
    and pg_catalog.to_regclass('public.itbmo_creem_transaction_unique') is not null;
$$;

revoke all on function public.itbmo_observe_creem_checkout_live(uuid,text,text,text,integer,integer,integer,text,timestamp with time zone) from public, anon, authenticated;
revoke all on function public.itbmo_record_creem_refund_live(text,text,text,text,integer) from public, anon, authenticated;
revoke all on function public.itbmo_creem_live_ready() from public, anon, authenticated;
grant execute on function public.itbmo_observe_creem_checkout_live(uuid,text,text,text,integer,integer,integer,text,timestamp with time zone) to service_role;
grant execute on function public.itbmo_record_creem_refund_live(text,text,text,text,integer) to service_role;
grant execute on function public.itbmo_creem_live_ready() to service_role;
commit;
