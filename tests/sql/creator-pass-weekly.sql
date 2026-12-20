begin;
do $$
declare
  owner_id uuid; other_id uuid; admin_id uuid; partner_code text;
  a uuid; b uuid; c uuid; d uuid; marker text; pass jsonb; r jsonb; rid uuid;
begin
  select profile_id,creator_code into owner_id,partner_code from public.creator_partners where status='active' and profile_id is not null limit 1;
  select id into other_id from public.profiles where id<>owner_id and auth_user_id is not null and email_verified limit 1;
  select id into admin_id from public.profiles where public.itbmo_accounting_admin(id) limit 1;
  if owner_id is null or other_id is null or admin_id is null then raise exception 'missing fixture'; end if;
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
select 'PASS: quota, ownership, generic isolation, expiry, idempotency, commission, admin, reset' as result;
