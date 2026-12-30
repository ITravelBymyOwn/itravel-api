-- Supabase QA only. Synthetic no-commission partner referral; no provider/network.
BEGIN;
SET LOCAL statement_timeout='45s';
SET LOCAL lock_timeout='3s';
DO $$
DECLARE fixture text:='partnerqa-'||gen_random_uuid()::text; auth_id uuid; buyer uuid; trip uuid; payment uuid; touch jsonb; lang text; n int;
BEGIN
 INSERT INTO auth.users(id,email) VALUES(gen_random_uuid(),fixture||'@example.invalid') RETURNING id INTO auth_id;
 INSERT INTO public.profiles(first_name,email,auth_user_id,email_verified) VALUES('QA referral',fixture||'@example.invalid',auth_id,true) RETURNING id INTO buyer;
 INSERT INTO public.trips(user_id) VALUES(buyer) RETURNING id INTO trip;
 touch:=jsonb_build_object('source','partner-fixture.example','medium','referral','campaign','partner_referral','content','site.home');
 INSERT INTO public.attributions(attribution_id,user_id,first_touch,last_meaningful_touch) VALUES(fixture,buyer,touch,touch);
 FOREACH lang IN ARRAY ARRAY['es','en','de','fr','pt-BR','it'] LOOP
  INSERT INTO public.marketing_touchpoints(event_id,attribution_id,user_id,trip_id,event_name,properties)
  VALUES(fixture||'-'||lang,fixture,buyer,trip,'planner_open',jsonb_build_object('source','partner-fixture.example','medium','referral','campaign_key','partner_referral','content','site.home','language',lang));
 END LOOP;
 INSERT INTO public.payments(user_id,trip_id,provider,amount,regular_amount,currency,status,metadata)
 VALUES(buyer,trip,'paypal',11.99,11.99,'USD','pending',jsonb_build_object('paypal_env','sandbox','product','itbmo_premium_journey')) RETURNING id INTO payment;
 UPDATE public.payments SET status='paid',provider_status='COMPLETED',provider_transaction_id=fixture,paid_at=now() WHERE id=payment;
 INSERT INTO public.marketing_touchpoints(event_id,attribution_id,user_id,trip_id,event_name,properties)
 VALUES(fixture||'-approved',fixture,buyer,trip,'payment_approved',jsonb_build_object('source','partner-fixture.example','medium','referral','campaign_key','partner_referral','content','site.home','language','es'));
 IF NOT EXISTS(SELECT 1 FROM public.attributions WHERE attribution_id=fixture AND first_touch=touch AND last_meaningful_touch=touch AND creator_id IS NULL AND promo_code_id IS NULL) THEN RAISE EXCEPTION 'REFERRAL_ATTRIBUTION_MISMATCH'; END IF;
 SELECT count(DISTINCT properties->>'language') INTO n FROM public.marketing_touchpoints WHERE attribution_id=fixture AND event_name='planner_open' AND properties->>'campaign_key'='partner_referral' AND NOT(properties ? 'creator' OR properties ? 'promotion_code');
 IF n<>6 THEN RAISE EXCEPTION 'REFERRAL_LANGUAGE_COVERAGE'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.payments WHERE id=payment AND status='paid' AND amount=11.99 AND promotion_code IS NULL) THEN RAISE EXCEPTION 'REFERRAL_PAYMENT_MISMATCH'; END IF;
 IF EXISTS(SELECT 1 FROM public.creator_commissions WHERE payment_id=payment) OR EXISTS(SELECT 1 FROM public.promo_redemptions WHERE trip_id=trip) THEN RAISE EXCEPTION 'REFERRAL_COMMISSION_OR_REDEMPTION'; END IF;
END $$;
ROLLBACK;
SELECT 'PASS: six synthetic referral visits; attribution retained; full-price synthetic sale; no promo redemption or commission; all rolled back' AS result;
