-- QA-only internal review appointments, not dispatch jobs.
create table public.outreach_astra_contact_planning (
 plan_id uuid not null,candidate_index integer not null,locale text not null,
 version integer not null,sequence integer not null check(sequence between 1 and 1000),
 event text not null check(event in ('schedule','cancel')),due date,note text,
 actor uuid not null references public.profiles(id) on delete restrict,
 created_at timestamptz not null default now(),
 primary key(plan_id,candidate_index,locale,version,sequence),
 foreign key(plan_id,candidate_index,locale,version) references public.outreach_astra_message_revisions(plan_id,candidate_index,locale,version) on delete restrict,
 check((event='schedule' and due is not null and note is null) or (event='cancel' and due is null and note is not null and length(note) between 5 and 300))
);
alter table public.outreach_astra_contact_planning enable row level security;
revoke all on public.outreach_astra_contact_planning from public,anon,authenticated,service_role;
grant select,insert on public.outreach_astra_contact_planning to service_role;
create index outreach_astra_contact_planning_actor_idx on public.outreach_astra_contact_planning(actor);
create function public.itbmo_astra_contact_queue(p_actor uuid,p_state text,p_offset integer)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare result jsonb; today date:=(now() at time zone 'America/Costa_Rica')::date;
begin
 if not public.itbmo_accounting_admin(p_actor) then return jsonb_build_object('status','forbidden'); end if;
 if p_state is null or p_state not in ('open','all') or p_offset is null or p_offset not between 0 and 100000 then return jsonb_build_object('status','invalid'); end if;
 with base as (
 select t.plan_id,t.candidate_index,t.locale,t.version,t.sequence,t.event,t.due,t.note,t.created_at,
 c.name campaign,p.market,d.source_url,d.contact_url,d.contact_kind,r.subject,
 coalesce(src.name,d.source_url) prospect,
 case when t.event='cancel' then 'cancelled'
 when c.state not in ('draft','active') or p.brief_revision is distinct from c.astra_brief_revision or p.market is distinct from c.astra_market or p.locale is distinct from c.astra_locale
 or p.id is distinct from (select id from public.outreach_astra_campaign_plans where campaign_id=c.id and brief_revision=c.astra_brief_revision order by created_at desc,id desc limit 1)
 or t.version is distinct from (select max(x.version) from public.outreach_astra_message_revisions x where x.plan_id=t.plan_id and x.candidate_index=t.candidate_index and x.locale=t.locale)
 then 'stale' when t.due<=today then 'due' else 'planned' end state
 from (select distinct on(plan_id,candidate_index,locale,version) * from public.outreach_astra_contact_planning order by plan_id,candidate_index,locale,version,sequence desc) t
 join public.outreach_astra_message_revisions r using(plan_id,candidate_index,locale,version)
 join public.outreach_astra_message_drafts d using(plan_id,candidate_index,locale)
 join public.outreach_astra_campaign_plans p on p.id=t.plan_id join public.outreach_campaigns c on c.id=p.campaign_id
 left join lateral (select item->>'name' name from public.outreach_astra_research_steps s join public.outreach_astra_discovery_runs dr on dr.id=s.run_id cross join lateral jsonb_array_elements(dr.rows) item where s.plan_id=d.plan_id and item->>'source_url'=d.source_url order by s.step limit 1) src on true
 ), filtered as (select * from base where p_state='all' or state in ('due','planned')),
 paged as (select * from filtered order by case state when 'due' then 0 when 'planned' then 1 else 2 end,due nulls last,created_at desc,plan_id,candidate_index,locale,version limit 20 offset p_offset)
 select jsonb_build_object('status','ok','today',today,'count',(select count(*) from filtered),'due_count',(select count(*) from base where state='due'),'rows',coalesce((select jsonb_agg(to_jsonb(paged)) from paged),'[]'::jsonb)) into result;
 return result;
end; $$;
create function public.itbmo_astra_contact_plan(p_actor uuid,p_plan uuid,p_index integer,p_locale text,p_version integer,p_sequence integer,p_event text,p_due date,p_note text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare p public.outreach_astra_campaign_plans%rowtype;c public.outreach_campaigns%rowtype;d public.outreach_astra_message_drafts%rowtype;r public.outreach_astra_message_revisions%rowtype;t public.outreach_astra_contact_planning%rowtype;today date:=(now() at time zone 'America/Costa_Rica')::date;
begin
 if not public.itbmo_accounting_admin(p_actor) then return jsonb_build_object('status','forbidden'); end if;
 if p_event is null or p_event not in ('schedule','cancel','read') or (p_event<>'read' and (p_sequence is null or p_sequence not between 0 and 999)) or p_version is null or p_version not between 1 and 1000 then return jsonb_build_object('status','invalid'); end if;
 select * into p from public.outreach_astra_campaign_plans where id=p_plan;
 if not found then return jsonb_build_object('status','missing');end if;
 select * into c from public.outreach_campaigns where id=p.campaign_id for update;
 select * into d from public.outreach_astra_message_drafts where plan_id=p_plan and candidate_index=p_index and locale=p_locale and state='complete' for update;
 if not found then return jsonb_build_object('status','missing');end if;
 select * into r from public.outreach_astra_message_revisions where plan_id=p_plan and candidate_index=p_index and locale=p_locale and version=p_version;
 if not found or r.review_state<>'approved' then return jsonb_build_object('status','not_approved');end if;
 select * into t from public.outreach_astra_contact_planning where plan_id=p_plan and candidate_index=p_index and locale=p_locale and version=p_version order by sequence desc limit 1;
 if p_event='read' then return jsonb_build_object('status','ok','sequence',coalesce(t.sequence,0),'event',t.event,'due',t.due);end if;
 if coalesce(t.sequence,0)<>p_sequence then return jsonb_build_object('status','conflict');end if;
 if p_event='schedule' then
  if c.state not in ('draft','active') or p.brief_revision is distinct from c.astra_brief_revision or p.market is distinct from c.astra_market or p.locale is distinct from c.astra_locale
  or p.id is distinct from (select id from public.outreach_astra_campaign_plans where campaign_id=c.id and brief_revision=c.astra_brief_revision order by created_at desc,id desc limit 1)
  or p_version is distinct from (select max(version) from public.outreach_astra_message_revisions where plan_id=p_plan and candidate_index=p_index and locale=p_locale)
  then return jsonb_build_object('status','campaign_conflict'); end if;
  if p_due is null or p_due<today or p_due>today+90 then return jsonb_build_object('status','invalid');end if;
  if t.event='schedule' then return jsonb_build_object('status','already_planned');end if;
 else
  if t.event is distinct from 'schedule' then return jsonb_build_object('status','conflict');end if;
  if p_note is null or length(trim(p_note)) not between 5 and 300 then return jsonb_build_object('status','invalid');end if;
 end if;
 insert into public.outreach_astra_contact_planning(plan_id,candidate_index,locale,version,sequence,event,due,note,actor)
 values(p_plan,p_index,p_locale,p_version,p_sequence+1,p_event,case when p_event='schedule' then p_due end,case when p_event='cancel' then trim(p_note) end,p_actor);
 return jsonb_build_object('status','ok','sequence',p_sequence+1);
end; $$;
revoke all on function public.itbmo_astra_contact_queue(uuid,text,integer),public.itbmo_astra_contact_plan(uuid,uuid,integer,text,integer,integer,text,date,text) from public,anon,authenticated,service_role;
grant execute on function public.itbmo_astra_contact_queue(uuid,text,integer),public.itbmo_astra_contact_plan(uuid,uuid,integer,text,integer,integer,text,date,text) to service_role;
