-- Internal campaign message suggestions. Not contact activity and not approved to send.
create table public.outreach_astra_message_drafts (
 plan_id uuid not null references public.outreach_astra_campaign_plans(id) on delete restrict,
 candidate_index integer not null check(candidate_index between 0 and 19),
 source_url text not null check(length(source_url) between 8 and 500),
 locale text not null check(locale in ('es','en','de','fr','pt-BR','it')),
 contact_url text not null check(length(contact_url) between 8 and 500),
 contact_kind text not null check(contact_kind in ('partnership','press','contact_form','contact_page')),
 actor uuid not null references public.profiles(id) on delete restrict,
 state text not null default 'running' check(state in ('running','complete','blocked','uncertain')),
 content jsonb not null default '{}'::jsonb check(jsonb_typeof(content)='object' and octet_length(content::text)<=4000 and
 ((state='complete' and content ? 'subject' and content ? 'body' and jsonb_typeof(content->'subject')='string' and jsonb_typeof(content->'body')='string'
 and length(content->>'subject') between 3 and 160 and length(content->>'body') between 20 and 2000) or (state<>'complete' and content='{}'::jsonb))),
 started_at timestamptz not null default now(),
 finished_at timestamptz,
 primary key(plan_id,candidate_index,locale)
);
alter table public.outreach_astra_message_drafts enable row level security;
revoke all on public.outreach_astra_message_drafts from public,anon,authenticated,service_role;
grant select,insert on public.outreach_astra_message_drafts to service_role;
grant update(state,content,started_at,finished_at,actor) on public.outreach_astra_message_drafts to service_role;
create index outreach_astra_message_drafts_actor_idx on public.outreach_astra_message_drafts(actor);
create function public.itbmo_astra_message_claim(p_actor uuid,p_plan uuid,p_index integer,p_source text,p_locale text,p_contact_url text,p_contact_kind text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare p public.outreach_astra_campaign_plans%rowtype; c public.outreach_campaigns%rowtype; claimed public.outreach_astra_message_drafts%rowtype;
begin
 if not public.itbmo_accounting_admin(p_actor) then return jsonb_build_object('status','forbidden'); end if;
 select * into p from public.outreach_astra_campaign_plans where id=p_plan;
 if not found or p_index is null or p_index not between 0 and 19 or p_source is null or length(p_source)>500
 or p_locale is null or p_locale not in ('es','en','de','fr','pt-BR','it') or p_contact_url is null or p_contact_kind is null
 then return jsonb_build_object('status','invalid'); end if;
 select * into c from public.outreach_campaigns where id=p.campaign_id for update;
 if not found or c.state in ('paused','closed') or c.astra_brief_revision is distinct from p.brief_revision
 or c.astra_market is distinct from p.market or c.astra_locale is distinct from p.locale
 or p.id is distinct from (select id from public.outreach_astra_campaign_plans where campaign_id=c.id and brief_revision=c.astra_brief_revision order by created_at desc,id desc limit 1)
 then return jsonb_build_object('status','campaign_conflict'); end if;
 if not exists(select 1 from public.outreach_astra_contact_checks x cross join lateral jsonb_array_elements(x.results) item
 where x.plan_id=p.id and x.candidate_index=p_index and x.source_url=p_source and x.state='complete' and item->>'url'=p_contact_url and item->>'kind'=p_contact_kind)
 or not exists(select 1 from public.outreach_astra_triage_batches t cross join lateral jsonb_array_elements(t.results) item
 where t.plan_id=p.id and t.state='complete' and item->>'source_url'=p_source)
 then return jsonb_build_object('status','campaign_conflict'); end if;
 if exists(select 1 from public.outreach_astra_message_drafts where plan_id=p.id and state='running') then return jsonb_build_object('status','research_in_progress'); end if;
 insert into public.outreach_astra_message_drafts(plan_id,candidate_index,source_url,locale,contact_url,contact_kind,actor)
 values(p_plan,p_index,p_source,p_locale,p_contact_url,p_contact_kind,p_actor)
 on conflict(plan_id,candidate_index,locale) do update set state='running',actor=p_actor,started_at=now(),finished_at=null
 where outreach_astra_message_drafts.state='blocked' and outreach_astra_message_drafts.source_url=p_source
 and outreach_astra_message_drafts.contact_url=p_contact_url and outreach_astra_message_drafts.contact_kind=p_contact_kind returning * into claimed;
 if not found then return jsonb_build_object('status','already_processed'); end if;
 return jsonb_build_object('status','claimed');
end; $$;
revoke all on function public.itbmo_astra_message_claim(uuid,uuid,integer,text,text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.itbmo_astra_message_claim(uuid,uuid,integer,text,text,text,text) to service_role;
