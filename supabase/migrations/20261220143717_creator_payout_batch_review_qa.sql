-- QA-only consolidated monthly proposal; no reservation, payment or provider operation.
create table public.creator_payout_batch_reviews (
 id uuid primary key default gen_random_uuid(),
 proposed_date date not null,
 items jsonb not null check(jsonb_typeof(items)='array' and jsonb_array_length(items) between 1 and 100),
 fingerprint text not null check(fingerprint ~ '^[0-9a-f]{64}$'),
 created_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now(),
 unique(proposed_date,fingerprint)
);
create table public.creator_payout_batch_decisions (
 batch_id uuid primary key references public.creator_payout_batch_reviews(id),
 decision text not null check(decision in ('approved_qa','discarded')),
 actor uuid not null references public.profiles(id),
 created_at timestamptz not null default now()
);
alter table public.creator_payout_batch_reviews enable row level security;
alter table public.creator_payout_batch_decisions enable row level security;
revoke all on public.creator_payout_batch_reviews,public.creator_payout_batch_decisions from public,anon,authenticated,service_role;
grant select,insert on public.creator_payout_batch_reviews,public.creator_payout_batch_decisions to service_role;
create function public.itbmo_creator_payout_batch_qa(p_actor uuid,p_action text,p_batch uuid,p_confirm boolean)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 c record; r jsonb; snap jsonb:='[]'::jsonb; rows jsonb:='[]'::jsonb; amount bigint:=0; fee bigint:=0;
 n int:=0; missing int:=0; fp text; b public.creator_payout_batch_reviews%rowtype; d public.creator_payout_batch_decisions%rowtype;
 dt date:=(now() at time zone 'America/Costa_Rica')::date; proposed date; state text;
begin
 if public.itbmo_accounting_admin(p_actor) is distinct from true then return jsonb_build_object('status','forbidden');end if;
 if p_action is null or p_action not in ('inspect','prepare','approve','discard') then return jsonb_build_object('status','invalid');end if;
 if p_action in ('approve','discard') and (p_confirm is distinct from true or p_batch is null) then return jsonb_build_object('status','invalid');end if;
 proposed:=(date_trunc('month',dt::timestamp)+interval '14 days')::date;
 if dt>proposed then proposed:=(proposed+interval '1 month')::date;end if;
 perform pg_advisory_xact_lock(hashtextextended('velyra-payout-batch-qa',0));
 if (select count(*) from public.creator_partners where status='active')>100 then return jsonb_build_object('status','limit_review');end if;
 for c in select id,creator_code from public.creator_partners where status='active' order by id loop
   r:=public.itbmo_creator_payout_review_qa(p_actor,c.creator_code,'inspect',null,false);
   if r->>'status' is distinct from 'ok' then return jsonb_build_object('status','data_unavailable');end if;
   rows:=rows||jsonb_build_array(jsonb_build_object('code',c.creator_code,'eligibility',r->>'eligibility','eligible_cents',r->'eligible_cents','held_cents',r->'held_cents'));
   if r->>'eligibility'='eligible' and r->>'state'<>'discarded' then
     n:=n+1;
     if p_action='prepare' and r->>'state' in ('none','stale') then
       r:=public.itbmo_creator_payout_review_qa(p_actor,c.creator_code,'prepare',null,false);
     end if;
     if r->>'status' is distinct from 'ok' then return jsonb_build_object('status','data_unavailable');end if;
     if r->>'state' not in ('prepared','approved_qa') then missing:=missing+1;continue;end if;
     snap:=snap||jsonb_build_array(jsonb_build_object('code',c.creator_code,'draft_id',r->>'draft_id','amount_cents',r->'amount_cents'));
     amount:=amount+(r->>'amount_cents')::bigint;
     fee:=fee+least(100,round((r->>'amount_cents')::numeric*0.02)::bigint);
   end if;
 end loop;
 fp:=encode(sha256(convert_to(jsonb_build_array(proposed,snap)::text,'UTF8')),'hex');
 select * into b from public.creator_payout_batch_reviews order by created_at desc,id desc limit 1;
 if b.id is not null then select * into d from public.creator_payout_batch_decisions where batch_id=b.id;end if;
 if p_action='prepare' then
  if n=0 or missing>0 then return jsonb_build_object('status','no_eligible');end if;
  insert into public.creator_payout_batch_reviews(proposed_date,items,fingerprint,created_by) values(proposed,snap,fp,p_actor)
  on conflict(proposed_date,fingerprint) do nothing;
  select * into b from public.creator_payout_batch_reviews where proposed_date=proposed and fingerprint=fp;
  select * into d from public.creator_payout_batch_decisions where batch_id=b.id;
 elsif p_action in ('approve','discard') then
  if b.id is distinct from p_batch or d.batch_id is not null then return jsonb_build_object('status','stale_or_decided');end if;
  if p_action='approve' and (n=0 or missing>0 or b.fingerprint is distinct from fp or b.proposed_date is distinct from proposed) then return jsonb_build_object('status','stale_or_decided');end if;
  insert into public.creator_payout_batch_decisions(batch_id,decision,actor) values(b.id,case when p_action='approve' then 'approved_qa' else 'discarded' end,p_actor) returning * into d;
 end if;
 state:=case when b.id is null then 'none' when d.decision='discarded' then 'discarded'
  when missing>0 or b.fingerprint is distinct from fp then 'stale' when d.decision='approved_qa' then 'approved_qa' else 'prepared' end;
 return jsonb_build_object('status','ok','state',state,'proposed_date',proposed,'batch_id',b.id,'candidates',n,'unprepared',missing,'rows',rows,
  'items',case when state in ('prepared','approved_qa') then b.items else '[]'::jsonb end,
  'amount_cents',case when state in ('prepared','approved_qa') then amount else null end,
  'fee_estimate_cents',case when state in ('prepared','approved_qa') then fee else null end,
  'payment_enabled',false);
end $$;
revoke all on function public.itbmo_creator_payout_batch_qa(uuid,text,uuid,boolean) from public,anon,authenticated,service_role;
grant execute on function public.itbmo_creator_payout_batch_qa(uuid,text,uuid,boolean) to service_role;
