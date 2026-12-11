-- Run ONLY in QA. All synthetic fixtures rolled back, no external providers.
begin;
do $$
declare a uuid; buyer uuid; trip uuid; creator uuid; promo uuid; redemption uuid; payment uuid;
 auth_id uuid:=gen_random_uuid(); ref text:='NETQA-'||gen_random_uuid()::text; result jsonb; n bigint;
begin
 select profile_id into a from public.accounting_entity_memberships where entity_key='itbmo-cr' and can_edit
 and public.itbmo_accounting_admin(profile_id) limit 1;
 if a is null then raise exception 'QA_ADMIN_REQUIRED'; end if;
 insert into auth.users(id,email) values(auth_id,lower(ref)||'@example.invalid');
 insert into public.profiles(first_name,email,auth_user_id,email_verified) values('QA net fixture',lower(ref)||'@example.invalid',auth_id,true) returning id into buyer;
 insert into public.trips(user_id) values(buyer) returning id into trip;
 insert into public.creator_partners(creator_code,display_name,status,commission_type,commission_value,hold_days,currency,profile_id)
 values('NETQA'||upper(left(replace(gen_random_uuid()::text,'-',''),12)),'QA net fixture','active','percentage',30,0,'USD',buyer) returning id into creator;
 insert into public.promo_codes(code,promo_type,creator_id,discount_value,currency,active,metadata)
 select creator_code,'percentage',creator,20,'USD',true,
 '{}'::jsonb
 from public.creator_partners where id=creator returning id into promo;
 result:=public.itbmo_publish_creator_deal_v2(a,(select code from public.promo_codes where id=promo),'percentage',20,'percentage',41);
 if result->>'outcome'<>'invalid' then raise exception '40 percent cap bypassed'; end if;
 result:=public.itbmo_publish_creator_deal_v2(a,(select code from public.promo_codes where id=promo),'percentage',20,'percentage',30);
 if result->>'rule_version'<>'NET_COMMERCIAL_V2' or result->>'outcome'<>'saved' then raise exception 'publish failed %',result; end if;
 insert into public.promo_redemptions(promo_code_id,user_id,trip_id,base_amount,discount_amount,final_amount,currency)
 values(promo,buyer,trip,11.99,2.40,9.59,'USD') returning id into redemption;
 if not exists(select 1 from public.promo_redemptions where id=redemption and (creator_net_terms->>'value')::numeric=30 and creator_commission_cents=0)
 then raise exception 'snapshot failed'; end if;
 update public.creator_partners set commission_value=40 where id=creator; -- snapshot cannot change
 insert into public.payments(user_id,trip_id,provider,amount,regular_amount,currency,status,promotion_code,metadata)
 select buyer,trip,'paypal',9.59,11.99,'USD','pending',code,
 jsonb_build_object('paypal_env','sandbox','product','itbmo_premium_journey','promo_redemption_id',redemption,'promo_code_id',promo)
 from public.promo_codes where id=promo returning id into payment;
 update public.payments set status='paid',provider_status='COMPLETED',provider_transaction_id=ref,paid_at=now()-interval '1 day' where id=payment;
 if exists(select 1 from public.creator_commissions where payment_id=payment) then raise exception 'premature commission'; end if;
 if not exists(select 1 from public.accounting_sale_breakdown where payment_id=payment and commercial_state='fiscal_pending' and commercial_net_base is null) then raise exception 'accounting pending state'; end if;
 if public.itbmo_reconcile_creator_net(buyer,payment,true)->>'status'<>'forbidden' then raise exception 'authorization bypass'; end if;
 result:=public.itbmo_reconcile_creator_net(a,payment,false);
 if result->>'status'<>'fiscal_pending' then raise exception 'expected fiscal pending: %',result; end if;
 update public.accounting_billing_sales set fiscal_status='ready',territorial_treatment='domestic',document_type='01',
 evidence_reference='QA fixture',reviewed_by=a,reviewed_at=now(),net_amount=7.93,vat_amount=1.66 where payment_id=payment;
 result:=public.itbmo_reconcile_creator_net(a,payment,false);
 if result->>'status'<>'fee_pending' then raise exception 'expected fee pending: %',result; end if;
 insert into public.accounting_paypal_movements(reference,movement_date,counterparty,currency,gross_amount,fee_amount,net_amount,event_code,imported_by)
 values(ref,((now()-interval '1 day') at time zone 'America/Costa_Rica')::date,'QA fixture','USD',9.59,-0.98,8.61,'T0000',a);
 result:=public.itbmo_reconcile_creator_net(a,payment,false);
 if result->>'status'<>'preview' or (result#>>'{evidence,commission_cents}')::int<>209
 then raise exception 'expected 209: %',result; end if;
 if exists(select 1 from public.creator_commissions where payment_id=payment) then raise exception 'preview mutated ledger'; end if;
 result:=public.itbmo_reconcile_creator_net(a,payment,true);
 if result->>'status'<>'reconciled' then raise exception 'failed reconcile %',result; end if;
 result:=public.itbmo_reconcile_creator_net(a,payment,true);
 if result->>'status'<>'reconciled' then raise exception 'retry failed'; end if;
 select payable_cents into n from public.creator_payout_balances where creator_id=creator and paypal_environment='sandbox';
 if n<>209 then raise exception 'wrong available %',n; end if;
 if not exists(select 1 from public.accounting_sale_breakdown where payment_id=payment and commercial_state='reconciled' and commercial_net_base=6.95 and commercial_remaining=4.86) then raise exception 'accounting breakdown mismatch'; end if;
 insert into public.accounting_paypal_movements(reference,movement_date,counterparty,currency,gross_amount,fee_amount,net_amount,event_code,imported_by,parent_reference)
 values(ref||'-R',current_date,'QA fixture','USD',-1,0,-1,'T1107',a,ref);
 select payable_cents into n from public.creator_payout_balances where creator_id=creator and paypal_environment='sandbox';
 if n<>0 then raise exception 'imported refund not blocked %',n; end if;
 update public.payments set status='partially_refunded',refund_amount=1 where id=payment;
 select payable_cents into n from public.creator_payout_balances where creator_id=creator and paypal_environment='sandbox';
 if n<>0 then raise exception 'refund did not block %',n; end if;
 if not exists(select 1 from public.creator_net_review_queue where payment_id=payment and review_state='refund_review')
 then raise exception 'refund queue missing'; end if;
 update public.payments set status='refunded',refund_amount=9.59 where id=payment;
 if not exists(select 1 from public.creator_commissions where payment_id=payment and reversed_cents=209)
 then raise exception 'full refund did not reverse'; end if;
end $$;
rollback;
