-- QA only: synthetic records, opening, fiscal evidence and exchange rates are rolled back.
begin;
do $$
declare a uuid; buyer uuid; trip uuid; creator uuid; promo uuid; redemption uuid; payment uuid;
 auth_id uuid; ref text; result jsonb; n bigint; scenario text; batch uuid; opening uuid; accrual uuid;
 recorded uuid; saleid uuid; entry uuid; sale_day date:=(now() at time zone 'America/Costa_Rica')::date-1;
 pay_day date:=(now() at time zone 'America/Costa_Rica')::date; sale_rev integer; pay_rev integer; doc_key text;
begin
 select profile_id into a from public.accounting_entity_memberships where entity_key='itbmo-cr' and can_edit
 and public.itbmo_accounting_admin(profile_id) limit 1;
 if a is null then raise exception 'QA_ADMIN_REQUIRED'; end if;
 if exists(select 1 from public.accounting_opening_settings where entity_key='itbmo-cr') then raise exception 'fixture requires empty QA opening'; end if;
 foreach scenario in array array['bank','refund'] loop
 auth_id:=gen_random_uuid(); ref:='JOURNALQA-'||gen_random_uuid();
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

 set constraints creator_accrual_on_reconciliation immediate;
 set constraints creator_accrual_on_reconciliation deferred;
 if scenario='bank' then
   result:=public.itbmo_creator_accrual_journal(a,payment,true);
   if result->>'status'<>'opening_pending' then raise exception 'opening gate: %',result; end if;
   insert into public.accounting_opening_settings(entity_key,functional_currency,cutoff_date,confirmed_by,confirmation_reference)
   values('itbmo-cr','CRC',sale_day-1,a,'QA opening synthetic');
   insert into public.accounting_opening_batches(entity_key,opening_date,currency,status,lines,total,created_by,approved_by,approved_at,approval_note)
   values('itbmo-cr',sale_day-1,'CRC','posted','[{"code":"1100","debit":10000,"credit":0},{"code":"3100","debit":0,"credit":10000}]',10000,a,a,now(),'QA only') returning id into batch;
   insert into public.accounting_journal_entries(entity_key,entry_date,currency,opening_batch_id,line_count,total,posted_by)
   values('itbmo-cr',sale_day-1,'CRC',batch,2,10000,a) returning id into opening;
   insert into public.accounting_journal_lines(entity_key,entry_id,code,debit,credit) values('itbmo-cr',opening,'1100',10000,0),('itbmo-cr',opening,'3100',0,10000);
   select coalesce(max(revision),0)+1 into sale_rev from public.accounting_bccr_sale_rates where entity_key='itbmo-cr' and effective_date=sale_day;
   select coalesce(max(revision),0)+1 into pay_rev from public.accounting_bccr_sale_rates where entity_key='itbmo-cr' and effective_date=pay_day;
   insert into public.accounting_bccr_sale_rates(entity_key,effective_date,revision,crc_per_usd,evidence,recorded_by)
   values('itbmo-cr',sale_day,sale_rev,500,'QA synthetic rate',a),('itbmo-cr',pay_day,pay_rev,510,'QA synthetic rate',a);
 end if;
 result:=public.itbmo_creator_accrual_journal(a,payment,true);
 if result->>'status'<>'sale_pending' then raise exception 'sale gate: %',result; end if;
 if public.itbmo_creator_accrual_journal(buyer,payment,true)->>'status'<>'forbidden' then raise exception 'authorization bypass'; end if;
 doc_key:=case when scenario='bank' then repeat('1',50) else repeat('2',50) end;
 update public.accounting_billing_sales set fiscal_status='accepted',document_key=doc_key,hacienda_response_path='QA-only-no-real-document' where payment_id=payment;
 result:=public.itbmo_checkout_sale_journal_fx('itbmo-cr',a,payment,true,sale_rev,'QA sale FX evidence');
 if result->>'status'<>'posted' then raise exception 'sale posting failed %',result; end if;
 saleid:=(result->>'id')::uuid;
 -- Fire only the deferred automation, leaving the balanced journal checks deferred.
 set constraints creator_accrual_on_sale,creator_accrual_on_reconciliation immediate;
 set constraints creator_accrual_on_sale,creator_accrual_on_reconciliation deferred;
 select entry_id into accrual from public.accounting_creator_journal_links where payment_id=payment and kind='accrual';
 if accrual is null then raise exception 'automatic accrual missing'; end if;
 if not exists(select 1 from public.accounting_journal_lines where entry_id=accrual and code='5300' and debit=1045)
 or not exists(select 1 from public.accounting_journal_lines where entry_id=accrual and code='2110' and credit=1045)
 then raise exception 'accrual imbalance or FX error'; end if;
 result:=public.itbmo_creator_accrual_journal(a,payment,true);
 if result->>'id'<>accrual::text then raise exception 'accrual duplicate'; end if;
 if scenario='bank' then
   result:=public.itbmo_accounting_record_creator_payment(a,(select creator_code from public.creator_partners where id=creator),209,pay_day,'bank','QA-BANK-001');
   if result->>'outcome'<>'recorded' then raise exception 'record payment: %',result; end if;
   recorded:=(result->>'id')::uuid;
   if not exists(select 1 from public.accounting_creator_accrual_queue where payment_id=payment and recorded_candidate_id=recorded) then raise exception 'payment candidate not exposed'; end if;
   result:=public.itbmo_creator_bank_payment_journal(a,payment,recorded,'QA-BANK',true,'QA evidence');
   if result->>'status'<>'bank_evidence_pending' then raise exception 'missing bank evidence: %',result; end if;
   insert into public.accounting_bank_statement_lines(entity_key,bank_account,currency,reference,booked_on,amount,imported_by)
   values('itbmo-cr','QA-BANK','CRC','QA-BANK-001',pay_day,-1065.90,a);
   result:=public.itbmo_creator_bank_payment_journal(a,payment,recorded,'QA-BANK',false,null);
   if result->>'status'<>'preview' or (result->>'fx_difference')::numeric<>20.90 then raise exception 'bank preview: %',result; end if;
   result:=public.itbmo_creator_bank_payment_journal(a,payment,recorded,'QA-BANK',true,'QA evidence verified');
   if result->>'status'<>'posted' then raise exception 'bank posting: %',result; end if;
   entry:=(result->>'id')::uuid;
   if not exists(select 1 from public.accounting_journal_lines where entry_id=entry and code='6600' and debit=20.90)
   or not exists(select 1 from public.accounting_bank_journal_matches where entry_id=entry and active)
   then raise exception 'bank difference or link missing'; end if;
   if public.itbmo_creator_bank_payment_journal(a,payment,recorded,'QA-BANK',true,'QA retry')->>'id'<>entry::text then raise exception 'bank duplicate'; end if;
 else
   update public.payments set status='refunded',refund_amount=9.59 where id=payment;
   result:=public.itbmo_creator_reversal_journal(a,payment,true);
   if result->>'status'<>'refund_evidence_pending' then raise exception 'refund evidence gate %',result; end if;
   insert into public.accounting_paypal_movements(reference,movement_date,counterparty,currency,gross_amount,fee_amount,net_amount,event_code,imported_by,parent_reference)
   values(ref||'-R',pay_day,'QA fixture','USD',-9.59,0,-9.59,'T1107',a,ref);
   result:=public.itbmo_checkout_refund_journal_fx('itbmo-cr',a,payment,ref||'-R',true,repeat('3',29)||'03'||repeat('3',19),pay_day,7.93,1.66,'QA fiscal refund evidence',500,pay_rev);
   if result->>'status'<>'posted' then raise exception 'refund posting %',result; end if;
   set constraints creator_reversal_on_refund,creator_reversal_on_commission immediate;
   set constraints creator_reversal_on_refund,creator_reversal_on_commission deferred;
   if not exists(select 1 from public.accounting_creator_journal_links where payment_id=payment and kind='reversal') then raise exception 'automatic reversal missing'; end if;
   result:=public.itbmo_creator_reversal_journal(a,payment,true);
   if result->>'status'<>'posted' then raise exception 'reversal posting %',result; end if;
   entry:=(result->>'id')::uuid;
   if not exists(select 1 from public.accounting_journal_lines where entry_id=entry and code='2110' and debit=1045)
   or not exists(select 1 from public.accounting_journal_lines where entry_id=entry and code='5300' and credit=1045) then raise exception 'reversal imbalance'; end if;
   if public.itbmo_creator_reversal_journal(a,payment,true)->>'id'<>entry::text then raise exception 'reversal duplicate'; end if;
 end if;
 end loop;
 result:=public.itbmo_accounting_reports('itbmo-cr',a,date_trunc('month',pay_day::timestamp)::date,'CRC','2110',0);
 if not exists(select 1 from jsonb_array_elements(result->'rows') j where j->>'source'='creator_bank_payment')
 or not exists(select 1 from jsonb_array_elements(result->'rows') j where j->>'source'='creator_reversal')
 then raise exception 'trace missing %',result; end if;
end $$;
set constraints all immediate;
rollback;
