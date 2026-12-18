-- QA database only; synthetic fixture and all changes are rolled back before the final assertion.
do $qa$
declare
  owner_id uuid;
  trip_id_qa uuid;
  payment_id_qa uuid;
  suffix text := replace(gen_random_uuid()::text,'-','');
  ch text := 'ch_'||suffix;
  txn text := 'tran_'||suffix;
  ord text := 'ord_'||suffix;
  ref_a text := 'ref_A'||suffix;
  ref_b text := 'ref_B'||suffix;
  ts timestamptz := clock_timestamp();
  p public.payments%rowtype;
  dup_blocked boolean := false;
begin
  select user_id into owner_id from public.payments where provider='creem' and metadata->>'provider_environment'='sandbox' limit 1;
  if owner_id is null then raise exception 'QA owner missing'; end if;
  begin
    insert into public.trips(user_id,trip_name) values(owner_id,'QA rollback checkout lifecycle') returning id into trip_id_qa;
    insert into public.payments(user_id,trip_id,provider,amount,regular_amount,metadata,provider_order_id)
      values(owner_id,trip_id_qa,'creem',11.99,11.99,'{"checkout_managed":true,"provider_environment":"sandbox","billing_country":"ES"}',ch) returning id into payment_id_qa;
    begin
      insert into public.payments(user_id,trip_id,provider,amount,regular_amount,metadata)
      values(owner_id,trip_id_qa,'paypal',11.99,11.99,'{"checkout_managed":true,"paypal_env":"sandbox"}');
    exception when unique_violation then dup_blocked:=true; end;
    if not dup_blocked then raise exception 'Duplicate managed checkout accepted'; end if;
    -- A confirmed terminal cancellation frees the attempt slot (provider identity is never reused).
    update public.payments set status='canceled',provider_status='expired' where id=payment_id_qa;
    ch:='ch_retry'||suffix;
    insert into public.payments(user_id,trip_id,provider,amount,regular_amount,metadata,provider_order_id)
      values(owner_id,trip_id_qa,'creem',11.99,11.99,'{"checkout_managed":true,"provider_environment":"sandbox","billing_country":"ES"}',ch) returning id into payment_id_qa;

    if public.itbmo_observe_creem_checkout(payment_id_qa,ch,txn,ord,1200,200,0,'paid',ts) <> 'review' then raise exception 'Wrong gross accepted'; end if;
    if public.itbmo_observe_creem_checkout(payment_id_qa,ch,txn,ord,1199,200,0,'paid',ts) <> 'paid' then raise exception 'Payment transition failed'; end if;
    if public.itbmo_observe_creem_checkout(payment_id_qa,ch,txn,ord,1199,200,0,'paid',ts) <> 'paid' then raise exception 'Duplicate observation failed'; end if;
    if not public.itbmo_record_creem_refund(ch,txn,ord,ref_a,100) then raise exception 'Partial refund failed'; end if;
    if not public.itbmo_record_creem_refund(ch,txn,ord,ref_a,100) then raise exception 'Duplicate refund acknowledgement failed'; end if;
    if public.itbmo_record_creem_refund(ch,txn,ord,ref_a,200) then raise exception 'Tampered refund accepted'; end if;
    if public.itbmo_record_creem_refund(ch,txn,ord,ref_b,1200) then raise exception 'Excess refund accepted'; end if;
    select * into p from public.payments where id=payment_id_qa;
    if p.refund_amount is distinct from 1.00 or p.status<>'paid' then raise exception 'Duplicate refund overcount or entitlement issue'; end if;
    if public.itbmo_observe_creem_checkout(payment_id_qa,ch,txn,ord,1199,200,100,'chargeback',ts+interval '1 second') <> 'chargeback' then raise exception 'Dispute transition failed'; end if;
    select * into p from public.payments where id=payment_id_qa;
    if p.status<>'pending' or p.provider_status<>'chargeback' then raise exception 'Dispute failed to suspend access'; end if;
    if public.itbmo_observe_creem_checkout(payment_id_qa,ch,txn,ord,1199,200,0,'paid',ts+interval '2 seconds') <> 'chargeback' then raise exception 'Stale paid restored disputed payment'; end if;
    if not public.itbmo_record_creem_refund(ch,txn,ord,ref_b,1099) then raise exception 'Full refund failed'; end if;
    select * into p from public.payments where id=payment_id_qa;
    if p.status<>'refunded' or p.refund_amount is distinct from 11.99 then raise exception 'Refund failed to revoke entitlement'; end if;
    if public.itbmo_observe_creem_checkout(payment_id_qa,ch,txn,ord,1199,200,0,'paid',ts+interval '3 seconds') <> 'refunded' then raise exception 'Late completion restored refunded access'; end if;
    raise exception using errcode='ZQ001',message='QA_PASS_ROLLBACK';
  exception when sqlstate 'ZQ001' then null;
  end;
end $qa$;
select 'PASS: duplicate attempt; confirmed cancellation releases lock; gross validation; repeated completion; partial/duplicate/tampered/excess refund; chargeback; stale payment; full refund; late completion; rollback' as result, count(*) as temporary_trips_remaining from public.trips where trip_name='QA rollback checkout lifecycle';
