begin;

alter table public.payments drop constraint payments_provider_check;
alter table public.payments add constraint payments_provider_check
  check (provider in ('paypal', 'tilopay', 'paddle'));

create unique index itbmo_one_managed_checkout on public.payments (trip_id)
  where status in ('pending', 'paid', 'refunded') and metadata->>'checkout_managed' = 'true';

create unique index itbmo_paddle_order_once on public.payments (provider_order_id)
  where provider = 'paddle' and provider_order_id is not null;

create function public.itbmo_guard_managed_payment_entitlement()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_table_name = 'payments' then
    if new.metadata->>'checkout_managed' is distinct from 'true' then return new; end if;
    perform 1 from public.trips where id = new.trip_id for update;
    if exists (select 1 from public.promo_redemptions r
      where r.trip_id = new.trip_id and r.final_amount = 0 and r.status = 'consumed') then
      raise exception 'CHECKOUT_ENTITLEMENT_EXISTS';
    end if;
  else
    if new.status <> 'consumed' or old.status = 'consumed' or new.final_amount <> 0 then return new; end if;
    perform 1 from public.trips where id = new.trip_id for update;
    if exists (select 1 from public.payments p where p.trip_id = new.trip_id
      and p.status in ('pending','paid') and p.metadata->>'checkout_managed' = 'true') then
      raise exception 'CHECKOUT_ATTEMPT_ACTIVE';
    end if;
  end if;
  return new;
end;
$$;

create trigger itbmo_guard_managed_payment before insert on public.payments
  for each row execute function public.itbmo_guard_managed_payment_entitlement();
create trigger itbmo_guard_free_redemption before update of status on public.promo_redemptions
  for each row execute function public.itbmo_guard_managed_payment_entitlement();
revoke all on function public.itbmo_guard_managed_payment_entitlement() from public, anon, authenticated;
grant execute on function public.itbmo_guard_managed_payment_entitlement() to service_role;

create function public.itbmo_snapshot_paddle_creator_terms()
returns trigger language plpgsql set search_path = '' as $$
declare
  terms record;
begin
  select partner.id, partner.commission_type, partner.commission_value
    into terms
  from public.promo_codes promo
  join public.creator_partners partner on partner.id = promo.creator_id
  where promo.id = new.promo_code_id and partner.currency = new.currency
    and promo.promo_type <> 'free_trip';

  if found then
    new.metadata := coalesce(new.metadata, '{}'::jsonb) || pg_catalog.jsonb_build_object(
      'paddle_creator_terms', pg_catalog.jsonb_build_object(
        'creator_id', terms.id, 'mode', terms.commission_type, 'value', terms.commission_value));
  end if;
  return new;
end;
$$;

create trigger promo_redemptions_snapshot_paddle_terms before insert on public.promo_redemptions
  for each row execute function public.itbmo_snapshot_paddle_creator_terms();
revoke all on function public.itbmo_snapshot_paddle_creator_terms() from public, anon, authenticated;
grant execute on function public.itbmo_snapshot_paddle_creator_terms() to service_role;

create function public.itbmo_finalize_paddle_checkout(
  p_payment_id uuid, p_provider_id text, p_tax_cents integer, p_net_cents integer, p_fee_cents integer
)
returns boolean language plpgsql set search_path = '' as $$
declare
  payment public.payments%rowtype;
  redemption public.promo_redemptions%rowtype;
  terms jsonb;
  commission integer;
begin
  select * into payment from public.payments where id = p_payment_id for update;
  if not found or payment.provider <> 'paddle'
     or payment.provider_order_id is distinct from p_provider_id
     or payment.metadata->>'provider_environment' is distinct from 'sandbox' then return false; end if;

  if payment.status = 'paid' then return true; end if;
  if payment.status <> 'pending' or payment.currency <> 'USD'
     or p_tax_cents is null or p_tax_cents < 0 or p_net_cents is null or p_net_cents <= 0
     or p_tax_cents::bigint + p_net_cents <> round(payment.amount * 100)
     or p_fee_cents < 0 then return false; end if;

  if payment.metadata->>'promo_redemption_id' is not null then
    select * into redemption from public.promo_redemptions
    where id = (payment.metadata->>'promo_redemption_id')::uuid and trip_id = payment.trip_id
      and user_id = payment.user_id and final_amount = payment.amount and currency = payment.currency
      and promo_code_id = (payment.metadata->>'promo_code_id')::uuid
    for update;
    if not found or redemption.status not in ('reserved','consumed') then return false; end if;

    if coalesce(redemption.creator_commission_cents, 0) > 0 then
      terms := redemption.metadata->'paddle_creator_terms';
      if terms->>'creator_id' is null or terms->>'mode' not in ('fixed','percentage') then return false; end if;
      commission := case when terms->>'mode' = 'fixed' then redemption.creator_commission_cents
        else round(p_net_cents * (terms->>'value')::numeric / 100)::integer end;
      if commission is null or commission < 0 or commission >= p_net_cents then return false; end if;
      if commission > 0 then
        insert into public.creator_commissions(payment_id, redemption_id, creator_id, currency,
          paypal_environment, sale_cents, commission_cents, eligible_at)
        values (payment.id, redemption.id, (terms->>'creator_id')::uuid, 'USD', 'sandbox',
          p_net_cents, commission, now() + make_interval(days => coalesce(redemption.creator_hold_days,30)));
      end if;
    end if;
    perform public.itbmo_consume_promo(redemption.id, payment.user_id, payment.trip_id);
  end if;

  update public.payments set status = 'paid', provider_status = 'completed',
    provider_transaction_id = p_provider_id, paid_at = now(), updated_at = now(),
    metadata = metadata || pg_catalog.jsonb_build_object(
      'seller', 'paddle', 'tax_cents', p_tax_cents, 'net_cents', p_net_cents, 'fee_cents', p_fee_cents)
  where id = payment.id;
  return true;
end;
$$;

revoke all on function public.itbmo_finalize_paddle_checkout(uuid,text,integer,integer,integer) from public, anon, authenticated;
grant execute on function public.itbmo_finalize_paddle_checkout(uuid,text,integer,integer,integer) to service_role;

create function public.itbmo_reconcile_paddle_adjustments(
  p_payment_id uuid, p_provider_id text, p_observed_at timestamptz, p_adjustments jsonb
)
returns boolean language plpgsql set search_path = '' as $$
declare
  payment public.payments%rowtype;
  item jsonb;
  direction integer;
  refunded integer := 0;
  refunded_net integer := 0;
  amount_cents integer;
  net_cents integer;
begin
  select * into payment from public.payments where id = p_payment_id for update;
  if not found or payment.provider <> 'paddle' or payment.provider_order_id is distinct from p_provider_id
     or payment.metadata->>'provider_environment' is distinct from 'sandbox' or payment.paid_at is null
     or p_observed_at is null or jsonb_typeof(p_adjustments) is distinct from 'array' then return false; end if;
  if (payment.metadata->>'paddle_adjustments_observed_at')::timestamptz >= p_observed_at then return true; end if;

  amount_cents := round(payment.amount * 100);
  net_cents := (payment.metadata->>'net_cents')::integer;
  for item in select value from jsonb_array_elements(p_adjustments) loop
    if item->>'status' is distinct from 'approved' then continue; end if;
    direction := case item->>'action' when 'refund' then 1 when 'chargeback' then 1
      when 'chargeback_reverse' then -1 else 0 end;
    if direction = 0 then continue; end if;
    if item->>'currency_code' is distinct from 'USD'
       or coalesce(item->'totals'->>'total','') !~ '^-?[0-9]+$'
       or coalesce(item->'totals'->>'subtotal','') !~ '^-?[0-9]+$' then return false; end if;
    refunded := refunded + direction * abs((item->'totals'->>'total')::integer);
    refunded_net := refunded_net + direction * abs((item->'totals'->>'subtotal')::integer);
  end loop;
  if refunded not between 0 and amount_cents or refunded_net not between 0 and net_cents then return false; end if;

  update public.payments set refund_amount = refunded::numeric / 100,
    status = case when refunded = amount_cents then 'refunded' else 'paid' end,
    updated_at = now(), metadata = metadata || jsonb_build_object(
      'paddle_adjustments', p_adjustments, 'paddle_adjustments_observed_at', p_observed_at,
      'refund_net_cents', refunded_net)
  where id = payment.id;
  update public.creator_commissions set reversed_cents =
    case when refunded = amount_cents then commission_cents
      else round(commission_cents::numeric * refunded_net / net_cents)::integer end
  where payment_id = payment.id;
  return true;
end;
$$;

revoke all on function public.itbmo_reconcile_paddle_adjustments(uuid,text,timestamptz,jsonb) from public, anon, authenticated;
grant execute on function public.itbmo_reconcile_paddle_adjustments(uuid,text,timestamptz,jsonb) to service_role;

commit;
