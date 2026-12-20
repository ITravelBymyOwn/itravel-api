-- QA-only rehearsal. This ledger cannot authorize or execute a payout.
create table public.creator_payout_review_drafts (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.creator_partners(id),
  proposed_date date not null,
  amount_cents integer not null check(amount_cents >= 5000),
  fingerprint text not null check(fingerprint ~ '^[a-f0-9]{64}$'),
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  unique(creator_id, proposed_date, fingerprint)
);
create index creator_payout_review_drafts_recent on public.creator_payout_review_drafts(creator_id,created_at desc);
create table public.creator_payout_review_decisions (
  draft_id uuid primary key references public.creator_payout_review_drafts(id),
  decision text not null check(decision in ('approved_qa','discarded')),
  actor uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);
alter table public.creator_payout_review_drafts enable row level security;
alter table public.creator_payout_review_decisions enable row level security;
revoke all on public.creator_payout_review_drafts,public.creator_payout_review_decisions from public,anon,authenticated,service_role;
grant select,insert on public.creator_payout_review_drafts,public.creator_payout_review_decisions to service_role;

create function public.itbmo_creator_payout_review_qa(p_actor uuid,p_code text,p_action text,p_draft uuid default null,p_confirm boolean default false)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  partner public.creator_partners%rowtype;
  proposal public.creator_payout_review_drafts%rowtype;
  decision public.creator_payout_review_decisions%rowtype;
  available bigint;
  pending bigint;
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
    exists(select 1 from public.creator_commissions c join public.payments p on p.id=c.payment_id
      where c.creator_id=partner.id and c.paypal_environment='sandbox' and c.currency='USD'
        and c.commission_cents>c.reversed_cents
        and (p.status is distinct from 'paid' or p.paid_at is null or p.paid_at>now()-interval '15 days' or c.settlement_review)),
    exists(select 1 from public.creator_payouts po where po.creator_id=partner.id and po.paypal_environment='sandbox'
      and (po.state in ('prepared','submitting','processing','review') or po.period=date_trunc('month',now() at time zone 'UTC')::date)),
    encode(sha256(convert_to(jsonb_build_array(partner.id,partner.status,partner.payout_method,partner.payout_reference,partner.currency,proposed,b.payable_cents,b.pending_cents,
      (select jsonb_agg(jsonb_build_array(c.payment_id,c.commission_cents,c.reversed_cents,c.eligible_at,c.settlement_review,c.commercial_evidence,p.status,p.paid_at,p.refund_amount) order by c.payment_id)
        from public.creator_commissions c join public.payments p on p.id=c.payment_id where c.creator_id=partner.id and c.paypal_environment='sandbox'),
      (select jsonb_agg(jsonb_build_array(po.id,po.state,po.amount_cents,po.period) order by po.id) from public.creator_payouts po where po.creator_id=partner.id and po.paypal_environment='sandbox'),
      (select jsonb_agg(jsonb_build_array(r.id,r.amount_cents,r.payment_date) order by r.id) from public.creator_recorded_payments r where r.creator_id=partner.id and r.paypal_environment='sandbox'))::text,'UTF8')),'hex')
    into available,pending,unsafe,existing,digest
    from public.creator_payout_balances b where b.creator_id=partner.id and b.paypal_environment='sandbox' and b.currency='USD';
  eligibility:=case
    when partner.status is distinct from 'active' then 'inactive'
    when partner.currency is distinct from 'USD' or partner.payout_method is distinct from 'paypal' or partner.payout_reference is null or partner.payout_reference !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then 'recipient_missing'
    when available is null or pending is null or available<0 or pending<0 or available>2147483647 then 'balance_review'
    when existing then 'existing_payout'
    when available<5000 then 'below_minimum'
    when unsafe then 'retention_or_review'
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
    'amount_cents',proposal.amount_cents,'proposed_date',proposal.proposed_date,
    'created_at',proposal.created_at,'decided_at',decision.created_at,'payment_enabled',false);
end $$;
revoke all on function public.itbmo_creator_payout_review_qa(uuid,text,text,uuid,boolean) from public,anon,authenticated,service_role;
grant execute on function public.itbmo_creator_payout_review_qa(uuid,text,text,uuid,boolean) to service_role;
