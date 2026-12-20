-- Requires isolated QA fixtures (zero prior commissions and payouts). All changes roll back.
do $test$
declare a uuid; c uuid; code text; p uuid; r uuid; p2 uuid; r2 uuid; j jsonb; draft uuid;
begin
 select id into a from public.profiles where public.itbmo_accounting_admin(id) limit 1;
 select id,creator_code into c,code from public.creator_partners where status='active' limit 1;
 select id into p from public.payments where status='paid' limit 1;
 select id into r from public.promo_redemptions limit 1;
 select id into p2 from public.payments where status='paid' and id<>p limit 1;
 select id into r2 from public.promo_redemptions where id<>r limit 1;
 if a is null or c is null or p is null or r is null or p2 is null or r2 is null then raise exception 'QA fixtures not available'; end if;
 begin
   update public.payments set paid_at=now()-interval '16 days' where id=p;
   insert into public.creator_commissions(payment_id,redemption_id,creator_id,currency,paypal_environment,sale_cents,commission_cents,reversed_cents,eligible_at,settlement_review)
   values(p,r,c,'USD','sandbox',20000,5000,0,now()-interval '1 day',false);
   update public.payments set paid_at=now()-interval '2 days' where id=p;
   j:=public.itbmo_creator_payout_review_qa(a,code,'prepare');
   if j->>'status' is distinct from 'retention_or_review' then raise exception 'retention bypass: %',j; end if;
   update public.payments set paid_at=now()-interval '16 days' where id=p;
   update public.payments set paid_at=now()-interval '2 days' where id=p2;
   insert into public.creator_commissions(payment_id,redemption_id,creator_id,currency,paypal_environment,sale_cents,commission_cents,reversed_cents,eligible_at,settlement_review)
   values(p2,r2,c,'USD','sandbox',12000,3000,0,now()-interval '1 day',false);
   j:=public.itbmo_creator_payout_review_qa(a,code,'inspect');
   if j->>'eligibility' is distinct from 'eligible' or (j->>'eligible_cents')::int is distinct from 5000 or (j->>'held_cents')::int is distinct from 3000 then raise exception 'partial retention: %',j; end if;
   -- Already held by the legacy view: never subtract it a second time.
   update public.creator_commissions set eligible_at=now()+interval '2 days' where payment_id=p2;
   j:=public.itbmo_creator_payout_review_qa(a,code,'inspect');
   if (j->>'eligible_cents')::int is distinct from 5000 or (j->>'held_cents')::int is distinct from 3000 then raise exception 'double hold: %',j; end if;
   update public.creator_commissions set eligible_at=now()-interval '1 day' where payment_id=p2;
   j:=public.itbmo_creator_payout_review_qa(a,code,'prepare');
   if j->>'state' is distinct from 'prepared' or (j->>'amount_cents')::int<>5000 then raise exception 'prepare: %',j; end if;
   draft:=(j->>'draft_id')::uuid;
   j:=public.itbmo_creator_payout_review_qa(a,code,'prepare');
   if (j->>'draft_id')::uuid is distinct from draft then raise exception 'duplicate draft'; end if;
   j:=public.itbmo_creator_payout_review_qa(a,code,'approve',draft,false);
   if j->>'status' is distinct from 'stale_or_unconfirmed' then raise exception 'confirmation bypass'; end if;
   j:=public.itbmo_creator_payout_review_qa(a,code,'approve',draft,true);
   if j->>'state' is distinct from 'approved_qa' or (j->>'payment_enabled')::boolean is distinct from false then raise exception 'approval: %',j; end if;
   update public.creator_commissions set reversed_cents=100 where payment_id=p;
   j:=public.itbmo_creator_payout_review_qa(a,code,'inspect');
   if j->>'state' is distinct from 'stale' then raise exception 'refund not invalidated: %',j; end if;
   if exists(select 1 from public.creator_payouts where creator_id=c) then raise exception 'payout created'; end if;
   raise exception using errcode='PZ001',message='rollback test fixture';
 exception when sqlstate 'PZ001' then null;
 end;
end $test$;
