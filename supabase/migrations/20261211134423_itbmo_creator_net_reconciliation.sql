-- QA first. Existing agreements and settlements are unchanged; new publication opt-in.
begin;
set local search_path=public,pg_catalog;
alter table public.promo_redemptions add column creator_net_terms jsonb, add column creator_net_zero_resolution jsonb;
alter table public.creator_commissions add column commercial_evidence jsonb, add column settlement_review boolean not null default false;

CREATE OR REPLACE FUNCTION public.itbmo_snapshot_creator_deal()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  select case when partner.status<>'active' then 0
    when partner.commission_type='fixed' then coalesce(round(partner.commission_value*100)::int,0)
    when partner.commission_type='percentage' then coalesce(round(new.final_amount*partner.commission_value)::int,0)
    else 0 end, greatest(0,coalesce(partner.hold_days,30))
  into new.creator_commission_cents,new.creator_hold_days
  from public.promo_codes promo join public.creator_partners partner on partner.id=promo.creator_id
  where promo.id=new.promo_code_id and promo.promo_type<>'free_trip' and partner.currency=new.currency;
  select jsonb_build_object('version','NET_COMMERCIAL_V2','revision',promo.metadata->>'agreement_revision',
    'creator_id',partner.id,'mode',partner.commission_type,'value',partner.commission_value,
    'hold_days',partner.hold_days)
  into new.creator_net_terms
  from public.promo_codes promo join public.creator_partners partner on partner.id=promo.creator_id
  where promo.id=new.promo_code_id and promo.metadata->>'commission_rule'='NET_COMMERCIAL_V2'
    and promo.promo_type<>'free_trip' and partner.status='active' and partner.currency=new.currency;
  if new.creator_net_terms is not null then
    new.creator_commission_cents:=0; -- do not allow the legacy PayPal/Paddle paths to accrue this agreement
    return new;
  end if;
  if new.creator_commission_cents >= round(new.final_amount*100) then
    raise exception 'PROMO_UNAVAILABLE';
  end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION public.itbmo_record_creator_commission()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  sale_cents integer;
  commission_cents integer;
  agreement record;
begin
  if new.provider <> 'paypal' or new.provider_transaction_id is null
    or new.currency <> 'USD' or coalesce(new.metadata->>'paypal_env','') not in ('live','sandbox')
    or new.promotion_code is null then
    return new;
  end if;

  if exists(select 1 from public.promo_redemptions r where r.id::text=new.metadata->>'promo_redemption_id' and r.creator_net_terms is not null) then
    if new.status in ('refunded','partially_refunded','canceled') or coalesce(new.refund_amount,0)>0 then
      update public.creator_commissions c set settlement_review=true,
        reversed_cents=case when new.status in ('refunded','canceled') then c.commission_cents else c.reversed_cents end
      where c.payment_id=new.id and c.commercial_evidence is not null;
    end if;
    return new;
  end if;
  if new.status in ('refunded','partially_refunded','canceled') or coalesce(new.refund_amount,0) > 0 then
    update public.creator_commissions c
    set reversed_cents = case
      when new.status in ('refunded','canceled') or new.refund_amount is null then c.commission_cents
      else least(c.commission_cents, round(c.commission_cents * new.refund_amount / new.amount)::integer)
    end where c.payment_id = new.id;
    return new;
  end if;

  if new.status <> 'paid' or new.paid_at is null
    or (new.metadata->>'promo_redemption_id') is null then
    return new;
  end if;

  select p.id as creator_id, p.commission_type, p.commission_value,
         coalesce(r.creator_hold_days,p.hold_days) as hold_days, r.id as redemption_id,
         r.creator_commission_cents as agreed_cents
  into agreement
  from public.promo_redemptions r
  join public.promo_codes promo on promo.id = r.promo_code_id
  join public.creator_partners p on p.id = promo.creator_id
  where r.id::text = new.metadata->>'promo_redemption_id'
    and r.promo_code_id::text = new.metadata->>'promo_code_id'
    and r.trip_id = new.trip_id and r.user_id = new.user_id
    and r.status in ('reserved','consumed')
    and r.final_amount = new.amount and r.currency = new.currency
    and promo.code = new.promotion_code and promo.promo_type <> 'free_trip'
    and (r.creator_commission_cents is not null or p.status = 'active') and p.currency = new.currency;

  if not found then
    return new;
  end if;

  sale_cents := round(new.amount * 100)::integer;
  commission_cents := coalesce(agreement.agreed_cents, case agreement.commission_type
    when 'fixed' then round(agreement.commission_value * 100)::integer
    when 'percentage' then round(sale_cents * agreement.commission_value / 100)::integer
    else 0 end);
  if commission_cents > 0 and commission_cents <= sale_cents then
    insert into public.creator_commissions(payment_id,redemption_id,creator_id,currency,
      paypal_environment,sale_cents,commission_cents,eligible_at)
    values (new.id,agreement.redemption_id,agreement.creator_id,new.currency,new.metadata->>'paypal_env',
      sale_cents,commission_cents,new.paid_at + make_interval(days => greatest(0,coalesce(agreement.hold_days,30))))
    on conflict do nothing;
  end if;
  return new;
end $function$;

create or replace view public.creator_payout_balances with (security_invoker=true) as SELECT p.id AS creator_id,
    p.creator_code,
    p.display_name,
    p.currency,
    scope.paypal_environment,
    COALESCE(c.pending_cents, (0)::bigint) AS pending_cents,
    ((COALESCE(c.earned_cents, (0)::bigint) - COALESCE(b.committed_cents, (0)::bigint)) - COALESCE(recorded.paid_cents, (0)::bigint)) AS payable_cents
   FROM ((((creator_partners p
     CROSS JOIN ( VALUES ('sandbox'::text), ('live'::text)) scope(paypal_environment))
     LEFT JOIN LATERAL ( SELECT sum((creator_commissions.commission_cents - creator_commissions.reversed_cents)) FILTER (WHERE (creator_commissions.eligible_at > now() OR creator_commissions.settlement_review OR (creator_commissions.commercial_evidence is not null and exists(select 1 from public.accounting_paypal_movements rm where rm.parent_reference=creator_commissions.commercial_evidence->>'capture_reference' and rm.event_code='T1107')))) AS pending_cents,
            sum((creator_commissions.commission_cents - creator_commissions.reversed_cents)) FILTER (WHERE (creator_commissions.eligible_at <= now() AND NOT creator_commissions.settlement_review AND NOT (creator_commissions.commercial_evidence is not null and exists(select 1 from public.accounting_paypal_movements rm where rm.parent_reference=creator_commissions.commercial_evidence->>'capture_reference' and rm.event_code='T1107')))) AS earned_cents
           FROM creator_commissions
          WHERE ((creator_commissions.creator_id = p.id) AND (creator_commissions.currency = p.currency) AND (creator_commissions.paypal_environment = scope.paypal_environment))) c ON (true))
     LEFT JOIN LATERAL ( SELECT sum(creator_payouts.amount_cents) AS committed_cents
           FROM creator_payouts
          WHERE ((creator_payouts.creator_id = p.id) AND (creator_payouts.currency = p.currency) AND (creator_payouts.paypal_environment = scope.paypal_environment) AND (creator_payouts.state <> ALL (ARRAY['failed'::text, 'returned'::text])))) b ON (true))
     LEFT JOIN LATERAL ( SELECT sum(creator_recorded_payments.amount_cents) AS paid_cents
           FROM creator_recorded_payments
          WHERE ((creator_recorded_payments.creator_id = p.id) AND (creator_recorded_payments.currency = p.currency) AND (creator_recorded_payments.paypal_environment = scope.paypal_environment))) recorded ON (true));

create function public.itbmo_guard_creator_net_snapshot()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if old.creator_net_terms is distinct from new.creator_net_terms
 or (old.creator_net_zero_resolution is not null and old.creator_net_zero_resolution is distinct from new.creator_net_zero_resolution)
 then raise exception 'IMMUTABLE_CREATOR_NET_SNAPSHOT'; end if;
 return new;
end $$;
revoke all on function public.itbmo_guard_creator_net_snapshot() from public,anon,authenticated;
grant execute on function public.itbmo_guard_creator_net_snapshot() to service_role;
create trigger creator_net_snapshot_immutable before update on public.promo_redemptions
for each row execute function public.itbmo_guard_creator_net_snapshot();

-- Versioned publication reuses the existing validation and locking rules.
create function public.itbmo_publish_creator_deal_v2(p_admin uuid,p_code text,p_mode text,p_discount numeric,p_commission_mode text,p_commission numeric)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare result jsonb; revision text; policy text;
begin
  if not public.itbmo_accounting_admin(p_admin) then return jsonb_build_object('outcome','forbidden'); end if;
  if p_commission_mode='percentage' and p_commission>40 then return jsonb_build_object('outcome','invalid'); end if;
  select metadata->>'commission_rule' into policy from public.promo_codes where code=p_code for update;
  result:=public.itbmo_publish_creator_deal(p_admin,p_code,p_mode,p_discount,p_commission_mode,p_commission);
  if result->>'outcome' is distinct from 'saved' then return result; end if;
  if policy is distinct from 'NET_COMMERCIAL_V2' then
    revision:=gen_random_uuid()::text;
    update public.promo_codes set metadata=metadata || jsonb_build_object('commission_rule','NET_COMMERCIAL_V2','agreement_revision',revision,'agreement_notified',false) where code=p_code;
    result:=result || jsonb_build_object('revision',revision,'notified',false);
  end if;
  return result || jsonb_build_object('rule_version','NET_COMMERCIAL_V2','commission_is_upper_bound',true);
end $$;

-- Pending sale facts are derived from the existing payment and redemption.
-- No second ledger; no synthetic commission is counted as payable.
create view public.creator_net_review_queue with (security_invoker=true) as
select p.id as payment_id, r.id as redemption_id, p.promotion_code as code, p.paid_at,
 p.amount as paid_amount, r.creator_net_terms->>'mode' as commission_mode,
 (r.creator_net_terms->>'value')::numeric as commission_value,
 case when r.creator_net_terms->>'mode'='percentage' then round(p.amount*(r.creator_net_terms->>'value')::numeric)
 else round((r.creator_net_terms->>'value')::numeric*100) end as upper_bound_cents,
 case when c.settlement_review or exists(select 1 from public.accounting_paypal_movements rm where rm.parent_reference=p.provider_transaction_id and rm.event_code='T1107') then 'refund_review' when c.payment_id is not null then 'reconciled'
 when r.creator_net_zero_resolution is not null then 'zero_resolved'
 when p.status<>'paid' or coalesce(p.refund_amount,0)>0 then 'refund_review'
 when b.reviewed_at is null or b.vat_amount is null or b.fiscal_status not in ('ready','submitted','accepted') then 'fiscal_pending'
 when m.reference is null then 'fee_pending' else 'review_ready' end as review_state,
 c.commission_cents, c.commercial_evidence, c.settlement_review
from public.payments p join public.promo_redemptions r on r.id::text=p.metadata->>'promo_redemption_id'
left join public.accounting_billing_sales b on b.payment_id=p.id
left join public.accounting_paypal_movements m on m.reference=p.provider_transaction_id
left join public.creator_commissions c on c.payment_id=p.id
where r.creator_net_terms->>'version'='NET_COMMERCIAL_V2' and p.provider='paypal'
 and p.metadata->>'paypal_env'='sandbox' and p.paid_at is not null
 and r.trip_id=p.trip_id and r.user_id=p.user_id and r.currency=p.currency and r.final_amount=p.amount
 and r.promo_code_id::text=p.metadata->>'promo_code_id';

-- Explicit admin reconciliation. Fiscal review and an imported matching PayPal
-- statement constitute evidence; no fee can be supplied by a browser.
create function public.itbmo_reconcile_creator_net(p_admin uuid,p_payment uuid,p_confirm boolean default false)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare p public.payments%rowtype; r public.promo_redemptions%rowtype;
 b public.accounting_billing_sales%rowtype; m public.accounting_paypal_movements%rowtype;
 c public.creator_commissions%rowtype; terms jsonb; evidence jsonb;
 creator uuid; gross integer; tax integer; fee integer; base integer; amount integer; available_at timestamptz;
begin
 if not public.itbmo_accounting_admin(p_admin) or not exists
 (select 1 from public.accounting_entity_memberships where profile_id=p_admin and entity_key='itbmo-cr' and can_edit)
 then return jsonb_build_object('status','forbidden'); end if;
 if p_confirm is null then return jsonb_build_object('status','invalid'); end if;
 select * into p from public.payments where id=p_payment for update;
 if not found or p.provider<>'paypal' or p.metadata->>'paypal_env' is distinct from 'sandbox'
 or p.metadata->>'product' is distinct from 'itbmo_premium_journey' or p.currency<>'USD' or p.paid_at is null
 or p.provider_status is distinct from 'COMPLETED' or nullif(btrim(p.provider_transaction_id),'') is null
 or p.amount<=0 or p.amount>1000000 or p.amount<>round(p.amount,2)
 then return jsonb_build_object('status','capture_not_verified'); end if;
 select * into r from public.promo_redemptions where id::text=p.metadata->>'promo_redemption_id' for update;
 if not found or r.creator_net_terms->>'version' is distinct from 'NET_COMMERCIAL_V2'
 or r.promo_code_id::text is distinct from p.metadata->>'promo_code_id'
 or r.trip_id<>p.trip_id or r.user_id<>p.user_id or r.currency<>p.currency or r.final_amount<>p.amount
 or r.status not in ('reserved','consumed','reversed')
 then return jsonb_build_object('status','agreement_not_verified'); end if;
 terms:=r.creator_net_terms; creator:=(terms->>'creator_id')::uuid;
 perform 1 from public.creator_partners where id=creator for update;
 if not found then return jsonb_build_object('status','agreement_not_verified'); end if;
 if p.status<>'paid' or coalesce(p.refund_amount,0)<>0 or p.refunded_at is not null or p.provider_refund_id is not null
 or r.status='reversed' or exists(select 1 from public.accounting_paypal_movements rm where rm.parent_reference=p.provider_transaction_id and rm.event_code='T1107') then return jsonb_build_object('status','refund_review'); end if;
 select * into c from public.creator_commissions where payment_id=p.id or redemption_id=r.id;
 if found then
   if c.payment_id<>p.id or c.commercial_evidence is null then return jsonb_build_object('status','conflict'); end if;
   return jsonb_build_object('status',case when c.settlement_review or exists(select 1 from public.accounting_paypal_movements rm where rm.parent_reference=p.provider_transaction_id and rm.event_code='T1107') then 'refund_review' else 'reconciled' end,'evidence',c.commercial_evidence);
 end if;
 if r.creator_net_zero_resolution is not null then return jsonb_build_object('status','zero_resolved','evidence',r.creator_net_zero_resolution); end if;
 select * into b from public.accounting_billing_sales where payment_id=p.id for update;
 if not found or b.processing_environment<>'sandbox' or b.provider<>'paypal' or b.capture_reference<>p.provider_transaction_id
 or b.paid_at<>p.paid_at or b.gross_amount<>p.amount or b.currency<>p.currency
 or b.fiscal_status not in ('ready','submitted','accepted') or b.reviewed_at is null or b.reviewed_by is null
 or nullif(btrim(b.evidence_reference),'') is null or b.vat_amount is null or b.net_amount is null
 or b.net_amount<=0 or b.vat_amount<0 or b.net_amount+b.vat_amount<>b.gross_amount or b.vat_amount<>round(b.vat_amount,2)
 or not coalesce((b.territorial_treatment='domestic' and b.document_type in ('01','04') and b.vat_amount>0)
 or (b.territorial_treatment='export' and b.document_type='09' and b.vat_amount=0),false)
 then return jsonb_build_object('status','fiscal_pending'); end if;
 select * into m from public.accounting_paypal_movements where reference=p.provider_transaction_id;
 if not found then return jsonb_build_object('status','fee_pending'); end if;
 if m.event_code not in ('T0000','T0005','T0006','T0007','T0011','T0019','T0022','T0023') or m.currency<>p.currency
 or m.movement_date<>(p.paid_at at time zone 'America/Costa_Rica')::date or m.gross_amount<>p.amount
 or m.fee_amount>0 or m.net_amount<0 or m.gross_amount+m.fee_amount<>m.net_amount
 or m.fee_amount<>round(m.fee_amount,2) or m.imported_by is null then return jsonb_build_object('status','fee_mismatch'); end if;
 if exists(select 1 from public.accounting_paypal_movements where parent_reference=p.provider_transaction_id and event_code='T1107')
 then return jsonb_build_object('status','refund_review'); end if;
 gross:=round(p.amount*100); tax:=round(b.vat_amount*100); fee:=round(-m.fee_amount*100);
 if gross-tax-fee<0 then return jsonb_build_object('status','margin_review'); end if;
 base:=gross-tax-fee;
 if terms->>'mode'='percentage' and (terms->>'value')::numeric between 0 and 40 then
 amount:=round(base*(terms->>'value')::numeric/100);
 elsif terms->>'mode'='fixed' and (terms->>'value')::numeric>=0 then
 amount:=case when base=0 then 0 else round((terms->>'value')::numeric*100) end;
 else return jsonb_build_object('status','agreement_not_verified'); end if;
 if amount>base then return jsonb_build_object('status','margin_review'); end if;
 available_at:=greatest(p.paid_at + make_interval(days=>greatest(0,(terms->>'hold_days')::integer)),now());
 evidence:=jsonb_build_object('version','NET_COMMERCIAL_V2','terms',terms,'gross_cents',gross,'tax_cents',tax,
 'fee_cents',fee,'base_cents',base,'commission_cents',amount,'remaining_cents',base-amount,'capture_reference',m.reference,
 'fiscal_reference',b.evidence_reference,'reconciled_by',p_admin,'reconciled_at',now(),'eligible_at',available_at);
 if not p_confirm then return jsonb_build_object('status','preview','evidence',evidence); end if;
 if amount=0 then
 update public.promo_redemptions set creator_net_zero_resolution=evidence where id=r.id;
 return jsonb_build_object('status','zero_resolved','evidence',evidence);
 end if;
 insert into public.creator_commissions(payment_id,redemption_id,creator_id,currency,paypal_environment,sale_cents,commission_cents,eligible_at,commercial_evidence)
 values(p.id,r.id,creator,'USD','sandbox',gross,amount,available_at,evidence);
 return jsonb_build_object('status','reconciled','evidence',evidence);
end $$;

revoke all on function public.itbmo_publish_creator_deal_v2(uuid,text,text,numeric,text,numeric),public.itbmo_reconcile_creator_net(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.itbmo_publish_creator_deal_v2(uuid,text,text,numeric,text,numeric),public.itbmo_reconcile_creator_net(uuid,uuid,boolean) to service_role;
revoke all on public.creator_net_review_queue from public,anon,authenticated;
grant select on public.creator_net_review_queue to service_role;
commit;

