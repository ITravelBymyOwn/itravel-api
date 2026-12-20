-- Preview/astra only. Private demonstration entitlement, never a public promotion.
create table public.creator_passes (
  partner_id uuid primary key references public.creator_partners(id),
  profile_id uuid not null unique references public.profiles(id),
  promo_code_id uuid not null unique references public.promo_codes(id),
  weekly_limit integer not null default 1 check (weekly_limit between 0 and 5),
  updated_by uuid references public.profiles(id),
  updated_at timestamptz not null default now()
);
alter table public.creator_passes enable row level security;
revoke all on public.creator_passes from public, anon, authenticated;
grant select,insert,update on public.creator_passes to service_role;
create index creator_pass_redemption_week_idx on public.promo_redemptions(promo_code_id, reserved_at);

create function public.itbmo_creator_pass_week() returns timestamptz
language sql stable set search_path='' as $$
 select date_trunc('week', now() at time zone 'America/Costa_Rica') at time zone 'America/Costa_Rica'
$$;

-- Self-service status, or administrator status/configuration by commercial code.
create function public.itbmo_creator_pass(p_actor uuid, p_partner_code text default null, p_limit integer default null)
returns jsonb language plpgsql set search_path='' as $$
declare
  partner public.creator_partners%rowtype;
  pass public.creator_passes%rowtype;
  marker uuid;
  week_start timestamptz := public.itbmo_creator_pass_week();
  used integer; held integer;
begin
  if p_partner_code is not null then
    if not coalesce(public.itbmo_accounting_admin(p_actor),false) then raise exception 'ADMIN_ACCESS_REQUIRED'; end if;
    select * into partner from public.creator_partners where creator_code=p_partner_code for update;
  else
    if p_limit is not null then raise exception 'ADMIN_ACCESS_REQUIRED'; end if;
    select * into partner from public.creator_partners where profile_id=p_actor for update;
  end if;
  if not found or partner.profile_id is null then return null; end if;
  select * into pass from public.creator_passes where partner_id=partner.id for update;
  if not found then
    if partner.status <> 'active' then return null; end if;
    insert into public.promo_codes(code,name,promo_type,registered_only,verified_only,active,metadata)
    values ('CP-' || upper(replace(gen_random_uuid()::text,'-','')),'Creator Pass (private)','free_trip',true,true,false,'{"creator_pass":true}')
    returning id into marker;
    insert into public.creator_passes(partner_id,profile_id,promo_code_id)
    values (partner.id,partner.profile_id,marker) returning * into pass;
  end if;
  if pass.profile_id <> partner.profile_id then raise exception 'PROMO_NOT_FOUND'; end if;
  if p_limit is not null then
    if p_limit not between 0 and 5 then raise exception 'INVALID_CREATOR_PASS_LIMIT'; end if;
    update public.creator_passes set weekly_limit=p_limit,updated_at=now(),updated_by=p_actor where partner_id=partner.id returning * into pass;
  end if;
  select count(*) filter(where status='consumed' and consumed_at >= week_start),
         count(*) filter(where status='reserved' and reserved_at >= week_start and reservation_expires_at > now())
    into used,held from public.promo_redemptions where promo_code_id=pass.promo_code_id;
  return jsonb_build_object('code',case when p_partner_code is null then (select code from public.promo_codes where id=pass.promo_code_id) end,
      'limit',pass.weekly_limit,'used',used,'reserved',held,
      'available',case when partner.status='active' then greatest(0,pass.weekly_limit-used-held) else 0 end,
      'active',partner.status='active' and pass.weekly_limit>0,
      'next_reset',week_start+interval '7 days');
end $$;

create function public.itbmo_reserve_creator_pass(p_code text,p_user_id uuid,p_trip_id uuid,p_session_id uuid)
returns jsonb language plpgsql set search_path='' as $$
declare
  pass public.creator_passes%rowtype;
  partner public.creator_partners%rowtype;
  r public.promo_redemptions%rowtype;
  week_start timestamptz := public.itbmo_creator_pass_week();
  pricing jsonb := public.itbmo_current_offer('preview');
  base numeric := (pricing->>'base_price_cents')::numeric/100;
  regular numeric := (pricing->>'regular_price_cents')::numeric/100;
begin
  if not exists(select 1 from public.profiles where id=p_user_id and auth_user_id is not null and email_verified)
  or not exists(select 1 from public.trips where id=p_trip_id and user_id=p_user_id) then raise exception 'PROMO_NOT_FOUND'; end if;
  select cp.* into pass from public.creator_passes cp join public.promo_codes pc on pc.id=cp.promo_code_id
    where pc.code=p_code and cp.profile_id=p_user_id;
  if not found then raise exception 'PROMO_NOT_FOUND'; end if;
  select * into partner from public.creator_partners where id=pass.partner_id for update;
  select * into pass from public.creator_passes where partner_id=partner.id for update;
  if partner.status <> 'active' or partner.profile_id is distinct from p_user_id or pass.weekly_limit=0 then raise exception 'PROMO_INACTIVE'; end if;
  if base is null or base<=0 or regular is null then raise exception 'PROMO_UNAVAILABLE'; end if;
  update public.promo_redemptions set status='canceled',canceled_at=now(),updated_at=now()
    where promo_code_id=pass.promo_code_id and status='reserved' and reservation_expires_at<=now();
  select * into r from public.promo_redemptions where promo_code_id=pass.promo_code_id and user_id=p_user_id and trip_id=p_trip_id
    and status in ('reserved','consumed') order by created_at desc limit 1;
  if not found then
    if (select count(*) from public.promo_redemptions where promo_code_id=pass.promo_code_id
      and ((status='consumed' and consumed_at>=week_start) or (status='reserved' and reserved_at>=week_start and reservation_expires_at>now()))) >= pass.weekly_limit
    then raise exception 'PROMO_USER_LIMIT'; end if;
    update public.promo_redemptions set status='canceled',canceled_at=now(),updated_at=now()
      where user_id=p_user_id and trip_id=p_trip_id and status='reserved';
    insert into public.promo_redemptions(promo_code_id,user_id,trip_id,session_id,status,base_amount,discount_amount,final_amount,currency,reservation_expires_at,metadata)
      values(pass.promo_code_id,p_user_id,p_trip_id,p_session_id,'reserved',base,base,0,'USD',
        least(now()+interval '15 minutes',week_start+interval '7 days'),
        jsonb_build_object('source','creator_pass','checkout_pricing',jsonb_build_object('regular_amount',regular)))
      returning * into r;
  end if;
  return jsonb_build_object('redemption_id',r.id,'promo_code_id',r.promo_code_id,'code',p_code,'promo_type','free_trip',
    'base_amount',r.base_amount,'regular_amount',regular,'discount_amount',r.discount_amount,'final_amount',r.final_amount,
    'currency','USD','reservation_expires_at',r.reservation_expires_at);
end $$;

-- The existing free entitlement consumer cannot bypass the pass's expiry, owner, quota or active-partner requirement.
create function public.itbmo_guard_creator_pass() returns trigger language plpgsql set search_path='' as $$
declare
  pass public.creator_passes%rowtype;
  partner public.creator_partners%rowtype;
  week_start timestamptz := public.itbmo_creator_pass_week();
begin
  if new.status <> 'consumed' or old.status='consumed' then return new; end if;
  select * into pass from public.creator_passes where promo_code_id=new.promo_code_id;
  if not found then return new; end if;
  select * into partner from public.creator_partners where id=pass.partner_id for update;
  select * into pass from public.creator_passes where partner_id=partner.id for update;
  if old.status<>'reserved' or new.user_id is distinct from pass.profile_id or partner.profile_id is distinct from pass.profile_id
     or partner.status<>'active' or pass.weekly_limit=0 or new.final_amount<>0 then raise exception 'PROMO_INACTIVE'; end if;
  if old.reservation_expires_at is null or old.reservation_expires_at<=now() or old.reserved_at<week_start then raise exception 'PROMO_RESERVATION_EXPIRED'; end if;
  if (select count(*) from public.promo_redemptions where promo_code_id=pass.promo_code_id and status='consumed' and consumed_at>=week_start and id<>new.id)>=pass.weekly_limit
    then raise exception 'PROMO_USER_LIMIT'; end if;
  new.creator_commission_cents := 0;
  return new;
end $$;
create trigger creator_pass_consume_guard before update of status on public.promo_redemptions
for each row execute function public.itbmo_guard_creator_pass();

revoke all on function public.itbmo_creator_pass_week(),public.itbmo_creator_pass(uuid,text,integer),public.itbmo_reserve_creator_pass(text,uuid,uuid,uuid),public.itbmo_guard_creator_pass() from public,anon,authenticated;
grant execute on function public.itbmo_creator_pass_week(),public.itbmo_creator_pass(uuid,text,integer),public.itbmo_reserve_creator_pass(text,uuid,uuid,uuid),public.itbmo_guard_creator_pass() to service_role;
