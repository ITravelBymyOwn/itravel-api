-- QA gpfoqnnncqisunmrlc only. Synthetic fixtures; all writes are rolled back.
begin;
do $$
declare a uuid; buyer uuid; trip uuid; creator uuid; promo uuid; redemption uuid; payment uuid;
 partner_profile uuid; prospect uuid; campaign uuid; creator_code_value text; ver integer;
 auth_id uuid:=gen_random_uuid(); ref text:='NETQA-'||gen_random_uuid()::text; result jsonb; n bigint;
begin
 select profile_id into a from public.accounting_entity_memberships where entity_key='itbmo-cr' and can_edit
 and public.itbmo_accounting_admin(profile_id) limit 1;
 if a is null then raise exception 'QA_ADMIN_REQUIRED'; end if;
 insert into auth.users(id,email) values(auth_id,lower(ref)||'@example.invalid');
 insert into public.profiles(first_name,email,auth_user_id,email_verified) values('QA net fixture',lower(ref)||'@example.invalid',auth_id,true) returning id into buyer;
 insert into public.trips(user_id) values(buyer) returning id into trip;
 insert into auth.users(id,email) values(gen_random_uuid(),lower(ref)||'-creator@example.invalid') returning id into auth_id;
 insert into public.profiles(first_name,email,auth_user_id,email_verified)
 values('QA Outreach',lower(ref)||'-creator@example.invalid',auth_id,true) returning id into partner_profile;

 result:=public.itbmo_creator_outreach(buyer,'list','{}');
 if result->>'status' is distinct from 'forbidden' then raise exception 'Prospects exposed to buyer'; end if;
 result:=public.itbmo_creator_outreach(a,'add',jsonb_build_object('name','QA Outreach','channel','blog',
  'source_url','https://example.invalid/'||ref,'country','CR','language','es','topic','viajes','audience',100,'note','Fixture QA'));
 if result->>'status' is distinct from 'saved' then raise exception 'Prospect: %',result; end if;
 prospect:=(result->>'id')::uuid;
 result:=public.itbmo_creator_outreach(a,'campaign_add',jsonb_build_object('name',ref,'goal','Prueba integrada QA'));
 if result->>'status' is distinct from 'saved' then raise exception 'Campaign: %',result; end if;
 campaign:=(result->>'id')::uuid;
 select version into ver from public.outreach_campaigns where id=campaign;
 result:=public.itbmo_creator_outreach(a,'campaign_update',jsonb_build_object('id',campaign,'version',ver,'state','active'));
 if result->>'status' is distinct from 'saved' then raise exception 'Campaign activation: %',result; end if;
 select version into ver from public.outreach_prospects where id=prospect;
 result:=public.itbmo_creator_outreach(a,'activity_add',jsonb_build_object('id',prospect,'version',ver,'campaign',ref,
  'kind','invitation','medium','other','locale','es','body','Invitación sintética registrada en QA'));
 if result->>'status' is distinct from 'saved' then raise exception 'Invitation: %',result; end if;

 creator_code_value:=public.itbmo_enroll_creator(partner_profile,'QA Outreach',lower(ref)||'-payout@example.invalid');
 select id into creator from public.creator_partners where profile_id=partner_profile and status='draft';
 select id into promo from public.promo_codes where creator_id=creator and not active and code=creator_code_value;
 if promo is null then raise exception 'Enrollment did not issue an inactive code'; end if;
 if public.itbmo_enroll_creator(partner_profile,'QA Outreach',lower(ref)||'-payout@example.invalid') is distinct from creator_code_value
 then raise exception 'Enrollment retry generated another code'; end if;
 result:=public.itbmo_creator_outreach(a,'conversion_match',jsonb_build_object('id',prospect,'code',creator_code_value));
 if result->>'partner_status' is distinct from 'draft' then raise exception 'Conversion preview: %',result; end if;
 select version into ver from public.outreach_prospects where id=prospect;
 result:=public.itbmo_creator_outreach(a,'conversion_link',jsonb_build_object('id',prospect,'version',ver,'code',creator_code_value));
 if result->>'status' is distinct from 'saved' then raise exception 'Conversion link: %',result; end if;
 select version into ver from public.outreach_prospects where id=prospect;
 result:=public.itbmo_creator_outreach(a,'conversion_link',jsonb_build_object('id',prospect,'version',ver,'code',creator_code_value));
 if result->>'status' is distinct from 'conversion_exists' then raise exception 'Duplicate conversion not rejected: %',result; end if;
 result:=public.itbmo_outreach_campaign_finance(a,'assign',jsonb_build_object('id',campaign,'code',creator_code_value));
 if result->>'status' is distinct from 'saved' then raise exception 'Campaign attribution: %',result; end if;
 -- Move the synthetic assignment before the synthetic capture to also test the hold window.
 update public.outreach_sales_assignments set starts_at=now()-interval '2 days' where campaign_id=campaign and creator_id=creator;
 update public.creator_partners set hold_days=0 where id=creator;
 result:=public.itbmo_publish_creator_deal_v2(a,(select code from public.promo_codes where id=promo),'percentage',20,'percentage',41);
 if result->>'outcome'<>'invalid' then raise exception '40 percent cap bypassed'; end if;
 result:=public.itbmo_publish_creator_deal_v2(a,(select code from public.promo_codes where id=promo),'percentage',20,'percentage',30);
 if result->>'rule_version'<>'NET_COMMERCIAL_V2' or result->>'outcome'<>'saved' then raise exception 'publish failed %',result; end if;
 if not exists(select 1 from public.promo_codes where id=promo and active and discount_value=20)
 or not exists(select 1 from public.creator_partners where id=creator and status='active') then
 raise exception 'Publishing the agreement did not activate the code and partner'; end if;
 -- Model the events emitted by each channel link; no provider call or live send.
 insert into public.marketing_touchpoints(event_id,event_name,properties)
 select ref||'-visit-'||channel,'planner_open',jsonb_build_object('source',channel,'channel',channel,'medium','creator','campaign_key','creator_partnership','creator',creator_code_value,'promotion_code',creator_code_value)
 from unnest(array['youtube','instagram','tiktok']) channel;
 insert into public.marketing_touchpoints(event_id,event_name,properties)
 select ref||'-web-'||placement,'planner_open',jsonb_build_object('source','website','channel','website','medium','creator','campaign_key','creator_partnership','creator',creator_code_value,'promotion_code',creator_code_value,'content',placement,'placement',placement)
 from unnest(array['site.home','site.sidebar']) placement;
 result:=public.itbmo_creator_summary(partner_profile,'sandbox');
 if (result#>>'{codes,0,visits}')::integer is distinct from 5
 or (result#>>'{codes,0,sales}')::integer is distinct from 0
 then raise exception 'Channel visits must not create sales: %',result; end if;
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
 if n is distinct from 209 then raise exception 'wrong available %',n; end if;
 result:=public.itbmo_creator_summary(partner_profile,'sandbox');
 if (result#>>'{codes,0,active}')::boolean is distinct from true
 or (result#>>'{codes,0,sales}')::integer is distinct from 1
 or (result->>'total_commission_cents')::integer is distinct from 209
 or (result#>>'{sales,0,sale_cents}')::integer is distinct from 959
 then raise exception 'Portal summary differs from sale or ledger: %',result; end if;
 if public.itbmo_creator_summary(buyer,'sandbox') is not null
 then raise exception 'Buyer can see partner summary'; end if;
 if not exists(select 1 from public.accounting_sale_breakdown where payment_id=payment and commercial_state='reconciled' and commercial_net_base=6.95 and commercial_remaining=4.86) then raise exception 'accounting breakdown mismatch'; end if;
 result:=public.itbmo_creator_outreach(a,'conversion_read',jsonb_build_object('id',prospect));
 if result#>>'{rows,0,partner_status}' is distinct from 'active' or result#>>'{rows,0,creator_code}' is distinct from creator_code_value
 then raise exception 'Active partner missing from prospect: %',result; end if;
 result:=public.itbmo_outreach_campaign_finance(a,'report',jsonb_build_object('id',campaign));
 if (result#>>'{summary,sales}')::integer is distinct from 1
 or (result#>>'{summary,gross}')::numeric is distinct from 9.59
 or (result#>>'{summary,commission}')::numeric is distinct from 2.09
 then raise exception 'Campaign totals differ from ledger: %',result; end if;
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
select 'prospect_to_attributed_sale_passed' as result;
