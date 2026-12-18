-- QA-only. One claim per saved strategy query, no automatic retry on uncertain costs.
create table public.outreach_astra_research_steps (
  plan_id uuid not null references public.outreach_astra_campaign_plans(id) on delete restrict,
  step integer not null check(step between 0 and 3),
  actor uuid not null references public.profiles(id) on delete restrict,
  state text not null default 'running' check(state in ('running','complete','no_sources','blocked','uncertain')),
  run_id uuid references public.outreach_astra_discovery_runs(id) on delete restrict,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  primary key(plan_id,step),
  check ((state in ('complete','no_sources') and run_id is not null) or (state not in ('complete','no_sources') and run_id is null))
);
alter table public.outreach_astra_research_steps enable row level security;
revoke all on public.outreach_astra_research_steps from public,anon,authenticated,service_role;
grant select,insert on public.outreach_astra_research_steps to service_role;
grant update(state,run_id,finished_at,started_at,actor) on public.outreach_astra_research_steps to service_role;
create index outreach_astra_research_steps_actor_idx on public.outreach_astra_research_steps(actor);
create index outreach_astra_research_steps_run_idx on public.outreach_astra_research_steps(run_id);

create function public.itbmo_astra_research_claim(p_actor uuid,p_plan uuid,p_step integer)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare p public.outreach_astra_campaign_plans%rowtype; c public.outreach_campaigns%rowtype; claimed public.outreach_astra_research_steps%rowtype;
begin
 if not public.itbmo_accounting_admin(p_actor) then return jsonb_build_object('status','forbidden'); end if;
 select * into p from public.outreach_astra_campaign_plans where id=p_plan;
 if not found or p_step is null or p_step not between 0 and 3 or jsonb_typeof(p.strategy->'queries') is distinct from 'array'
    or p_step>=jsonb_array_length(p.strategy->'queries') then return jsonb_build_object('status','invalid'); end if;
 select * into c from public.outreach_campaigns where id=p.campaign_id for update;
 if not found or c.state in ('closed','paused') or c.astra_brief_revision is distinct from p.brief_revision
     or c.astra_market is distinct from p.market or c.astra_locale is distinct from p.locale
     or p.id is distinct from (select id from public.outreach_astra_campaign_plans where campaign_id=c.id and brief_revision=c.astra_brief_revision order by created_at desc,id desc limit 1)
 then return jsonb_build_object('status','campaign_conflict'); end if;
 -- Only one active request per strategy. Uncertain prior attempts block automatic continuation.
 if exists(select 1 from public.outreach_astra_research_steps where plan_id=p_plan and state in ('running','uncertain')) then
   return jsonb_build_object('status','research_in_progress'); end if;
 insert into public.outreach_astra_research_steps(plan_id,step,actor) values(p_plan,p_step,p_actor)
 on conflict(plan_id,step) do update set state='running',actor=p_actor,started_at=now(),finished_at=null
 where outreach_astra_research_steps.state='blocked' returning * into claimed;
 if not found then return jsonb_build_object('status','already_processed'); end if;
 return jsonb_build_object('status','claimed');
end; $$;
revoke all on function public.itbmo_astra_research_claim(uuid,uuid,integer) from public,anon,authenticated,service_role;
grant execute on function public.itbmo_astra_research_claim(uuid,uuid,integer) to service_role;
