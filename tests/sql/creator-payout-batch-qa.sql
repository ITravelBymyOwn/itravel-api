-- Isolated QA only; no changes survive.
do $test$
declare a uuid; c uuid; p uuid; r uuid; j jsonb; b uuid; original_count bigint;
begin
 select id into a from public.profiles where public.itbmo_accounting_admin(id) limit 1;
 select id into c from public.creator_partners where status='active' limit 1;
 select id into p from public.payments where status='paid' and not exists(select 1 from public.creator_commissions where payment_id=payments.id) limit 1;
 select id into r from public.promo_redemptions where not exists(select 1 from public.creator_commissions where redemption_id=promo_redemptions.id) limit 1;
 if a is null or c is null or p is null or r is null then raise exception 'QA fixtures not available';end if;
 select count(*) into original_count from public.creator_payouts;
 begin
  update public.payments set paid_at=now()-interval '16 days' where id=p;
  insert into public.creator_commissions(payment_id,redemption_id,creator_id,currency,paypal_environment,sale_cents,commission_cents,reversed_cents,eligible_at,settlement_review)
  values(p,r,c,'USD','sandbox',20000,5000,0,now()-interval '1 day',false);
  j:=public.itbmo_creator_payout_batch_qa(a,'prepare',null,false);
  if j->>'state' is distinct from 'prepared' or (j->>'amount_cents')::int<>5000 or (j->>'fee_estimate_cents')::int<>100 then raise exception 'prepare: %',j;end if;
  b:=(j->>'batch_id')::uuid;
  j:=public.itbmo_creator_payout_batch_qa(a,'prepare',null,false);
  if (j->>'batch_id')::uuid is distinct from b then raise exception 'duplicate: %',j;end if;
  j:=public.itbmo_creator_payout_batch_qa(a,'approve',b,false);
  if j->>'status' is distinct from 'invalid' then raise exception 'approval without confirmation: %',j;end if;
  j:=public.itbmo_creator_payout_batch_qa(a,'approve',b,true);
  if j->>'state' is distinct from 'approved_qa' or j->>'payment_enabled' is distinct from 'false' then raise exception 'approve: %',j;end if;
  update public.creator_commissions set reversed_cents=100 where payment_id=p;
  j:=public.itbmo_creator_payout_batch_qa(a,'inspect',null,false);
  if j->>'state' is distinct from 'stale' then raise exception 'refund should invalidate: %',j;end if;
  if (select count(*) from public.creator_payouts)<>original_count then raise exception 'unexpected payout created';end if;
  j:=public.itbmo_creator_payout_batch_qa(gen_random_uuid(),'inspect',null,false);
  if j->>'status' is distinct from 'forbidden' then raise exception 'permission bypass';end if;
  raise exception using errcode='PZ001',message='rollback QA batch';
 exception when sqlstate 'PZ001' then null;
 end;
end $test$;
select 'PASS: batch preparation, fee, idempotency, approval, refund invalidation, no payout, authorization; rollback' as result;
