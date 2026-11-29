CREATE OR REPLACE FUNCTION public.itbmo_enroll_creator(p_profile uuid, p_name text, p_payout_email text)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  owner_email text;
  partner_id uuid;
  code_value text;
begin
  if char_length(trim(p_name)) not between 1 and 100
    or p_payout_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
    or char_length(p_payout_email) > 254 then return null; end if;

  select email into owner_email from public.profiles
  where id = p_profile and email_verified and auth_user_id is not null and account_status = 'active'
  for update;
  if not found then return null; end if;

  select creator_code into code_value from public.creator_partners where profile_id = p_profile;
  if found then return code_value; end if;

  code_value := 'VIAJE-' || upper(left(replace(gen_random_uuid()::text, '-', ''), 12));
  insert into public.creator_partners
    (profile_id, creator_code, display_name, platform, contact_email, status,
     commission_type, commission_value, currency, hold_days, payout_method, payout_reference)
    values (p_profile, code_value, trim(p_name), 'other', owner_email, 'draft',
      null, null, 'USD', 30, 'paypal', p_payout_email)
    returning id into partner_id;
  insert into public.promo_codes
    (creator_id, code, name, promo_type, discount_value, currency, active, registered_only, verified_only)
    values (partner_id, code_value, trim(p_name), 'percentage', 0, 'USD', false, true, true);
  return code_value;
end $function$
;

create or replace function public.itbmo_publish_creator_deal(
  p_admin uuid, p_code text, p_mode text, p_discount numeric,
  p_commission_mode text, p_commission numeric
) returns jsonb
language plpgsql
set search_path to ''
as $function$
declare
  promo public.promo_codes%rowtype;
  partner public.creator_partners%rowtype;
  buyer_price integer := (public.itbmo_current_offer('preview')->>'base_price_cents')::integer;
  final_cents integer;
  commission_cents integer;
  revision text;
  sent boolean;
  recipient text;
  language text;
begin
  if not public.itbmo_accounting_admin(p_admin) then
    return jsonb_build_object('outcome','forbidden');
  end if;
  if p_code is null or p_code !~ '^[A-Z0-9][A-Z0-9_-]{2,39}$'
    or p_mode is null or p_mode not in ('fixed','percentage')
    or p_commission_mode is null or p_commission_mode not in ('fixed','percentage')
    or p_discount is null or p_discount <= 0 or p_discount > 999999.99 or p_discount <> round(p_discount,2)
    or p_commission is null or p_commission < 0 or p_commission > 999999.99 or p_commission <> round(p_commission,2)
    or (p_mode = 'percentage' and p_discount >= 100)
    or (p_commission_mode = 'percentage' and p_commission >= 100)
    or buyer_price is null then
    return jsonb_build_object('outcome','invalid');
  end if;
  final_cents := buyer_price - case p_mode when 'percentage' then round(buyer_price * p_discount / 100)
    else round(p_discount * 100) end;
  commission_cents := case p_commission_mode when 'percentage' then round(final_cents * p_commission / 100)
    else round(p_commission * 100) end;
  if final_cents >= buyer_price or final_cents <= commission_cents or final_cents <= 0 then
    return jsonb_build_object('outcome','invalid');
  end if;

  -- Lock the same promotion row checkout locks before it snapshots the agreement.
  select pc.* into promo from public.promo_codes pc
  join public.creator_partners cp on cp.id = pc.creator_id and cp.creator_code = pc.code
  where pc.code = p_code and pc.currency = 'USD' and pc.promo_type in ('fixed','percentage')
  for update of pc;
  if not found then return jsonb_build_object('outcome','not_found'); end if;
  select * into partner from public.creator_partners where id = promo.creator_id for update;
  if partner.status not in ('draft','active') then return jsonb_build_object('outcome','unavailable'); end if;
  select p.email, p.preferred_language into recipient,language
  from public.profiles p where p.id = partner.profile_id and p.account_status = 'active' and p.email_verified
    and p.auth_user_id is not null;
  if not found then return jsonb_build_object('outcome','account_required'); end if;

  revision := promo.metadata->>'agreement_revision';
  sent := coalesce((promo.metadata->>'agreement_notified')::boolean,false);
  if revision is null or not promo.active or partner.status = 'draft'
    or promo.promo_type is distinct from p_mode or promo.discount_value is distinct from p_discount
    or partner.commission_type is distinct from p_commission_mode or partner.commission_value is distinct from p_commission then
    revision := gen_random_uuid()::text;
    sent := false;
    update public.promo_codes set promo_type = p_mode, discount_value = p_discount, active = true,
      metadata = coalesce(metadata,'{}'::jsonb) || jsonb_build_object('agreement_revision',revision,'agreement_notified',false)
      where id = promo.id;
    update public.creator_partners set commission_type = p_commission_mode, commission_value = p_commission, status = 'active'
      where id = partner.id;
  end if;
  return jsonb_build_object('outcome','saved','code',p_code,'base_cents',buyer_price,'final_cents',final_cents,
    'commission_cents',commission_cents,'revision',revision,'notified',sent,'recipient',recipient,
    'language',language,'name',partner.display_name);
end
$function$;

create or replace function public.itbmo_mark_creator_deal_notified(p_code text, p_revision text)
returns void
language sql
set search_path to ''
as $function$
  update public.promo_codes
  set metadata = metadata || jsonb_build_object('agreement_notified',true)
  where code = p_code and metadata->>'agreement_revision' = p_revision;
$function$;

revoke execute on function public.itbmo_publish_creator_deal(uuid,text,text,numeric,text,numeric) from public,anon,authenticated;
revoke execute on function public.itbmo_mark_creator_deal_notified(text,text) from public,anon,authenticated;
grant execute on function public.itbmo_publish_creator_deal(uuid,text,text,numeric,text,numeric) to service_role;
grant execute on function public.itbmo_mark_creator_deal_notified(text,text) to service_role;
