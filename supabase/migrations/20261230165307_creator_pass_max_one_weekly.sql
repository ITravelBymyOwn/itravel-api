-- ITBMO: strict maximum one personal itinerary per collaborator per Costa Rica calendar week.
-- Applied to QA only; production execution requires approval. Fail closed if legacy
-- limits exceed one; do not silently reduce an existing collaborator's entitlement.
do $$
begin
  if exists(select 1 from public.creator_passes where weekly_limit not between 0 and 1) then
    raise exception 'CREATOR_PASS_LIMIT_RECONCILIATION_REQUIRED';
  end if;
end $$;
alter table public.creator_passes
  add constraint creator_passes_max_one_weekly_check check (weekly_limit between 0 and 1);
create or replace function public.itbmo_creator_pass(p_actor uuid, p_partner_code text default null, p_limit integer default null)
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
    if p_limit not between 0 and 1 then raise exception 'INVALID_CREATOR_PASS_LIMIT'; end if;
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

revoke all on function public.itbmo_creator_pass(uuid,text,integer) from public,anon,authenticated;
grant execute on function public.itbmo_creator_pass(uuid,text,integer) to service_role;
