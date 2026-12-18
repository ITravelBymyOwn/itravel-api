-- Persist public professional contact page candidates; no addresses, permissions or sends.
create table public.outreach_astra_contact_checks (
 plan_id uuid not null references public.outreach_astra_campaign_plans(id) on delete restrict,
 candidate_index integer not null check(candidate_index between 0 and 19),
 source_url text not null check(length(source_url) between 8 and 500),
 actor uuid not null references public.profiles(id) on delete restrict,
 state text not null default 'running' check(state in ('running','complete','no_sources','blocked','uncertain')),
 results jsonb not null default '[]'::jsonb check(jsonb_typeof(results)='array' and octet_length(results::text)<=4000 and
 ((state='complete' and jsonb_array_length(results) between 1 and 3) or (state<>'complete' and jsonb_array_length(results)=0))),
 started_at timestamptz not null default now(),
 finished_at timestamptz,
 primary key(plan_id,candidate_index)
);
alter table public.outreach_astra_contact_checks enable row level security;
revoke all on public.outreach_astra_contact_checks from public,anon,authenticated,service_role;
grant select,insert on public.outreach_astra_contact_checks to service_role;
grant update(state,results,started_at,finished_at,actor) on public.outreach_astra_contact_checks to service_role;
create index outreach_astra_contact_checks_actor_idx on public.outreach_astra_contact_checks(actor);
create function public.itbmo_astra_contact_claim(p_actor uuid,p_plan uuid,p_index integer,p_source text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare p public.outreach_astra_campaign_plans%rowtype; c public.outreach_campaigns%rowtype; claimed public.outreach_astra_contact_checks%rowtype;
begin
 if not public.itbmo_accounting_admin(p_actor) then return jsonb_build_object('status','forbidden'); end if;
 select * into p from public.outreach_astra_campaign_plans where id=p_plan;
 if not found or p_index is null or p_index not between 0 and 19 or p_source is null or length(p_source)>500
 or jsonb_typeof(p.strategy->'queries') is distinct from 'array' then return jsonb_build_object('status','invalid'); end if;
 select * into c from public.outreach_campaigns where id=p.campaign_id for update;
 if not found or c.state in ('paused','closed') or c.astra_brief_revision is distinct from p.brief_revision
 or c.astra_market is distinct from p.market or c.astra_locale is distinct from p.locale
 or p.id is distinct from (select id from public.outreach_astra_campaign_plans where campaign_id=c.id and brief_revision=c.astra_brief_revision order by created_at desc,id desc limit 1)
 then return jsonb_build_object('status','campaign_conflict'); end if;
 if jsonb_array_length(p.strategy->'queries') not between 1 and 4 or
 (select count(*) from public.outreach_astra_research_steps where plan_id=p_plan and state in ('complete','no_sources'))<>jsonb_array_length(p.strategy->'queries')
 or not exists(select 1 from public.outreach_astra_research_steps s join public.outreach_astra_discovery_runs r on r.id=s.run_id cross join lateral jsonb_array_elements(r.rows) item where s.plan_id=p_plan and s.state='complete' and item->>'source_url'=p_source and item->>'channel'='blog')
 then return jsonb_build_object('status','campaign_conflict'); end if;
 if exists(select 1 from public.outreach_astra_contact_checks where plan_id=p_plan and state='running') then return jsonb_build_object('status','research_in_progress'); end if;
 insert into public.outreach_astra_contact_checks(plan_id,candidate_index,source_url,actor) values(p_plan,p_index,p_source,p_actor)
 on conflict(plan_id,candidate_index) do update set state='running',actor=p_actor,started_at=now(),finished_at=null
 where outreach_astra_contact_checks.state='blocked' and outreach_astra_contact_checks.source_url=p_source returning * into claimed;
 if not found then return jsonb_build_object('status','already_processed'); end if;
 return jsonb_build_object('status','claimed');
end; $$;
revoke all on function public.itbmo_astra_contact_claim(uuid,uuid,integer,text) from public,anon,authenticated,service_role;
grant execute on function public.itbmo_astra_contact_claim(uuid,uuid,integer,text) to service_role;
