-- QA review only. Independently retain recent sales without authorizing or reserving a transfer.
create or replace function public.itbmo_creator_payout_review_qa(p_actor uuid,p_code text,p_action text,p_draft uuid default null,p_confirm boolean default false)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  partner public.creator_partners%rowtype;
  proposal public.creator_payout_review_drafts%rowtype;
  decision public.creator_payout_review_decisions%rowtype;
  available bigint;
  pending bigint;
  extra_hold bigint;
  raw_available bigint;
  digest text;
  unsafe boolean;
  existing boolean;
  today date := (now() at time zone 'America/Costa_Rica')::date;
  proposed date := (date_trunc('month',today::timestamp)+interval '14 days')::date;
  eligibility text;
  state text;
begin
  if public.itbmo_accounting_admin(p_actor) is distinct from true then return jsonb_build_object('status','forbidden'); end if;
  if p_action is null or p_action not in ('inspect','prepare','approve','discard') or p_code is null or p_code !~ '^[A-Z0-9][A-Z0-9_-]{2,39}$' then return jsonb_build_object('status','invalid'); end if;
  if today>proposed then proposed := (proposed+interval '1 month')::date; end if;
  select * into partner from public.creator_partners where creator_code=p_code;
  if not found then return jsonb_build_object('status','not_found'); end if;
  perform pg_advisory_xact_lock(hashtextextended('velyra-payout-review-qa:'||partner.id::text,0));
  -- Re-read the recipient after acquiring the lock. Never return it or its fingerprint.
  select * into partner from public.creator_partners where id=partner.id;
  select b.payable_cents,b.pending_cents,
    -- The existing view already excludes unreleased, review and disputed entries.
    -- Subtract only the positive recent entries that it actually treated as earned.
    holds.extra_hold, holds.unsafe,
    exists(select 1 from public.creator_payouts po where po.creator_id=partner.id and po.paypal_environment='sandbox'
      and (po.state in ('prepared','submitting','processing','review') or po.period=date_trunc('month',proposed::timestamp)::date)),
    encode(sha256(convert_to(jsonb_build_array(partner.id,partner.status,partner.payout_method,partner.payout_reference,partner.currency,proposed,b.payable_cents,b.pending_cents,holds.extra_hold,holds.unsafe,
      (select jsonb_agg(jsonb_build_array(c.payment_id,c.commission_cents,c.reversed_cents,c.eligible_at,c.settlement_review,c.commercial_evidence,p.status,p.paid_at,p.refund_amount) order by c.payment_id)
        from public.creator_commissions c join public.payments p on p.id=c.payment_id where c.creator_id=partner.id and c.paypal_environment='sandbox'),
      (select jsonb_agg(jsonb_build_array(po.id,po.state,po.amount_cents,po.period) order by po.id) from public.creator_payouts po where po.creator_id=partner.id and po.paypal_environment='sandbox'),
      (select jsonb_agg(jsonb_build_array(r.id,r.amount_cents,r.payment_date) order by r.id) from public.creator_recorded_payments r where r.creator_id=partner.id and r.paypal_environment='sandbox'))::text,'UTF8')),'hex')
    into raw_available,pending,extra_hold,unsafe,existing,digest
    from public.creator_payout_balances b
    cross join lateral (
      select coalesce(sum(c.commission_cents-c.reversed_cents) filter (where p.status='paid' and p.paid_at is not null and p.paid_at>now()-interval '15 days'),0)::bigint as extra_hold,
        coalesce(bool_or(p.status is distinct from 'paid' or p.paid_at is null or p.paid_at>now()),false) as unsafe
      from public.creator_commissions c join public.payments p on p.id=c.payment_id
      where c.creator_id=partner.id and c.paypal_environment='sandbox' and c.currency='USD'
        and c.commission_cents>c.reversed_cents and c.eligible_at<=now() and not c.settlement_review
        and not (c.commercial_evidence is not null and exists(select 1 from public.accounting_paypal_movements rm
          where rm.parent_reference=(c.commercial_evidence->>'capture_reference') and rm.event_code='T1107'))
    ) holds where b.creator_id=partner.id and b.paypal_environment='sandbox' and b.currency='USD';
  available:=raw_available-extra_hold;
  pending:=pending+extra_hold;
  eligibility:=case
    when partner.status is distinct from 'active' then 'inactive'
    when partner.currency is distinct from 'USD' or partner.payout_method is distinct from 'paypal' or partner.payout_reference is null or partner.payout_reference !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then 'recipient_missing'
    when available is null or pending is null or available<0 or pending<0 or available>2147483647 then 'balance_review'
    when existing then 'existing_payout'
    when unsafe then 'retention_or_review'
    when available<5000 and extra_hold>0 and raw_available>=5000 then 'retention_or_review'
    when available<5000 then 'below_minimum'
    else 'eligible' end;
  select * into proposal from public.creator_payout_review_drafts where creator_id=partner.id order by created_at desc,id desc limit 1;
  if proposal.id is not null then select * into decision from public.creator_payout_review_decisions where draft_id=proposal.id; end if;
  if p_action='prepare' then
    if eligibility<>'eligible' then return jsonb_build_object('status',eligibility); end if;
    insert into public.creator_payout_review_drafts(creator_id,proposed_date,amount_cents,fingerprint,created_by)
       values(partner.id,proposed,available::integer,digest,p_actor)
       on conflict(creator_id,proposed_date,fingerprint) do nothing;
    select * into proposal from public.creator_payout_review_drafts where creator_id=partner.id and proposed_date=proposed and fingerprint=digest;
    select * into decision from public.creator_payout_review_decisions where draft_id=proposal.id;
  elsif p_action in ('approve','discard') then
    if p_confirm is distinct from true or p_draft is null or proposal.id is distinct from p_draft then return jsonb_build_object('status','stale_or_unconfirmed'); end if;
    if decision.draft_id is not null then return jsonb_build_object('status','already_decided'); end if;
    if p_action='approve' and (eligibility<>'eligible' or proposal.fingerprint is distinct from digest or proposal.proposed_date is distinct from proposed) then return jsonb_build_object('status','stale_or_unconfirmed'); end if;
    insert into public.creator_payout_review_decisions(draft_id,decision,actor)
      values(proposal.id,case when p_action='approve' then 'approved_qa' else 'discarded' end,p_actor)
      returning * into decision;
  end if;
  state:=case when proposal.id is null then 'none'
    when decision.decision='discarded' then 'discarded'
    when eligibility<>'eligible' or proposal.fingerprint is distinct from digest or proposal.proposed_date is distinct from proposed then 'stale'
    when decision.decision='approved_qa' then 'approved_qa' else 'prepared' end;
  return jsonb_build_object('status','ok','eligibility',eligibility,'state',state,'draft_id',proposal.id,
    'eligible_cents',case when available>=0 and not unsafe then available else null end,
    'held_cents',case when pending>=0 then pending else null end,
    'amount_cents',proposal.amount_cents,'proposed_date',proposal.proposed_date,
    'created_at',proposal.created_at,'decided_at',decision.created_at,'payment_enabled',false);
end $$;
revoke all on function public.itbmo_creator_payout_review_qa(uuid,text,text,uuid,boolean) from public,anon,authenticated,service_role;
grant execute on function public.itbmo_creator_payout_review_qa(uuid,text,text,uuid,boolean) to service_role;
