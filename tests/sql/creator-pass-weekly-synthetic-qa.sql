-- QA ONLY: synthetic profiles and partner; rollback every write. No provider or external send.
BEGIN;
SET LOCAL statement_timeout='45s';
SET LOCAL lock_timeout='3s';
do $$
declare
  owner_id uuid; other_id uuid; admin_id uuid; partner_code text;
  a uuid; b uuid; c uuid; d uuid; marker text; pass jsonb; r jsonb; rid uuid; auth_id uuid; fixture text := 'passqa-'||gen_random_uuid()::text; deal jsonb;
begin
  select id into admin_id from public.profiles where public.itbmo_accounting_admin(id) limit 1;
  if admin_id is null then raise exception 'QA_ADMIN_REQUIRED'; end if;
  insert into auth.users(id,email) values(gen_random_uuid(),fixture||'-owner@example.invalid') returning id into auth_id;
  insert into public.profiles(first_name,email,auth_user_id,email_verified) values('QA pass owner',fixture||'-owner@example.invalid',auth_id,true) returning id into owner_id;
  insert into auth.users(id,email) values(gen_random_uuid(),fixture||'-other@example.invalid') returning id into auth_id;
  insert into public.profiles(first_name,email,auth_user_id,email_verified) values('QA pass other',fixture||'-other@example.invalid',auth_id,true) returning id into other_id;
  partner_code:=public.itbmo_enroll_creator(owner_id,'QA weekly pass',fixture||'-payout@example.invalid');
  deal:=public.itbmo_publish_creator_deal_v2(admin_id,partner_code,'percentage',20,'percentage',30);
  if deal->>'outcome' is distinct from 'saved' then raise exception 'fixture activation failed'; end if;
  pass:=public.itbmo_creator_pass(owner_id);
  marker:=pass->>'code';
  if (pass->>'limit')::int<>1 or (pass->>'available')::int<>1 then raise exception 'default quota failed'; end if;
  insert into public.trips(user_id) values(owner_id) returning id into a;
  insert into public.trips(user_id) values(owner_id) returning id into b;
  insert into public.trips(user_id) values(other_id) returning id into c;
  begin
    perform public.itbmo_reserve_creator_pass(marker,other_id,c,null);
    raise exception 'foreign owner accepted';
  exception when others then if sqlerrm<>'PROMO_NOT_FOUND' then raise; end if; end;
  begin
    perform public.itbmo_reserve_promo(marker,other_id,c,null,11.99,'USD',true,true);
    raise exception 'generic bypass accepted';
  exception when others then if sqlerrm<>'PROMO_INACTIVE' then raise; end if; end;
  r:=public.itbmo_reserve_creator_pass(marker,owner_id,a,null);
  rid:=(r->>'redemption_id')::uuid;
  if (r->>'final_amount')::numeric<>0 then raise exception 'not free'; end if;
  if (public.itbmo_reserve_creator_pass(marker,owner_id,a,null)->>'redemption_id')::uuid<>rid then raise exception 'idempotency failed'; end if;
  begin
    perform public.itbmo_reserve_creator_pass(marker,owner_id,b,null);
    raise exception 'quota bypass';
  exception when others then if sqlerrm<>'PROMO_USER_LIMIT' then raise; end if; end;
  update public.promo_redemptions set reservation_expires_at=now()-interval '1 second' where id=rid;
  begin
    perform public.itbmo_consume_promo(rid,owner_id,a);
    raise exception 'expired consumption accepted';
  exception when others then if sqlerrm<>'PROMO_RESERVATION_EXPIRED' then raise; end if; end;
  r:=public.itbmo_reserve_creator_pass(marker,owner_id,b,null); rid:=(r->>'redemption_id')::uuid;
  perform public.itbmo_consume_promo(rid,owner_id,b);
  if (public.itbmo_creator_pass(owner_id)->>'used')::int<>1 then raise exception 'not counted'; end if;
  if (select creator_commission_cents from public.promo_redemptions where id=rid) is distinct from 0 then raise exception 'commission recorded'; end if;
  begin
    perform public.itbmo_creator_pass(gen_random_uuid(),partner_code,5);
    raise exception 'unauthorized quota update';
  exception when others then if sqlerrm<>'ADMIN_ACCESS_REQUIRED' then raise; end if; end;
  begin
    perform public.itbmo_creator_pass(admin_id,partner_code,2);
    raise exception 'MAX_ONE_WEEKLY_NOT_ENFORCED';
  exception when others then if sqlerrm<>'INVALID_CREATOR_PASS_LIMIT' then raise; end if; end;
  begin
    update public.creator_passes set weekly_limit=2 where profile_id=owner_id;
    raise exception 'MAX_ONE_WEEKLY_CONSTRAINT_MISSING';
  exception when check_violation then null; end;
  if (public.itbmo_creator_pass(owner_id)->>'limit')::int<>1 then raise exception 'limit drift'; end if;
  perform public.itbmo_creator_pass(admin_id,partner_code,0);
  begin
    perform public.itbmo_reserve_creator_pass(marker,owner_id,a,null);
    raise exception 'paused pass accepted';
  exception when others then if sqlerrm<>'PROMO_INACTIVE' then raise; end if; end;
  perform public.itbmo_creator_pass(admin_id,partner_code,1);
  update public.promo_redemptions set consumed_at=public.itbmo_creator_pass_week()-interval '1 day' where id=rid;
  if (public.itbmo_creator_pass(owner_id)->>'available')::int<>1 then raise exception 'week reset failed'; end if;
end $$;
rollback;
select 'PASS (synthetic profiles; rollback): strict max one in RPC and table, quota, ownership, generic isolation, expiry, idempotency, commission, admin, reset' as result;
