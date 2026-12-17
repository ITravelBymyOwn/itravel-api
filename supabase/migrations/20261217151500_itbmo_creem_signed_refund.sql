create function public.itbmo_record_creem_refund(
  p_checkout text, p_transaction text, p_order text, p_refund text, p_cents integer
) returns boolean
language plpgsql
set search_path = ''
as $$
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
      and metadata->>'provider_environment' = 'sandbox'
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
$$;

revoke all on function public.itbmo_record_creem_refund(text,text,text,text,integer)
  from public, anon, authenticated;
grant execute on function public.itbmo_record_creem_refund(text,text,text,text,integer)
  to service_role;
