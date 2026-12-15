alter table public.payments
  drop constraint payments_provider_check,
  add constraint payments_provider_check check (provider in ('paypal','tilopay','paddle','creem'));

create unique index itbmo_creem_checkout_unique on public.payments (provider_order_id)
  where provider = 'creem' and provider_order_id is not null;
create unique index itbmo_creem_transaction_unique on public.payments (provider_transaction_id)
  where provider = 'creem' and provider_transaction_id is not null;

create function public.itbmo_observe_creem_checkout(
  p_id uuid, p_checkout text, p_transaction text, p_order text,
  p_gross integer, p_tax integer, p_refunded integer, p_status text, p_observed_at timestamptz
) returns text
language plpgsql
set search_path = ''
as $$
declare
  payment public.payments%rowtype;
  redemption public.promo_redemptions%rowtype;
  payout_state text;
begin
  select * into payment from public.payments where id = p_id for update;
  if not found or payment.provider <> 'creem' or payment.currency <> 'USD'
     or payment.metadata->>'provider_environment' is distinct from 'sandbox'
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
$$;

revoke all on function public.itbmo_observe_creem_checkout(uuid,text,text,text,integer,integer,integer,text,timestamptz)
  from public, anon, authenticated;
grant execute on function public.itbmo_observe_creem_checkout(uuid,text,text,text,integer,integer,integer,text,timestamptz)
  to service_role;

create view public.itbmo_creem_reconciliation with (security_invoker = true) as
  select id as payment_id, trip_id, provider_order_id as checkout_id, provider_transaction_id as transaction_id,
    metadata->>'creem_order' as order_id, status, provider_status, currency,
    metadata->>'billing_country' as billing_country, amount, refund_amount, paid_at, updated_at,
    (metadata->>'tax_cents')::integer as tax_cents, (metadata->>'net_cents')::integer as before_fee_cents,
    (metadata->>'fee_cents')::integer as fee_cents, metadata->>'creator_settlement' as creator_settlement,
    metadata->>'promo_redemption_id' as redemption_id, metadata->>'provider_environment' as environment
  from public.payments where provider = 'creem';
revoke all on public.itbmo_creem_reconciliation from public, anon, authenticated;
grant select on public.itbmo_creem_reconciliation to service_role;
