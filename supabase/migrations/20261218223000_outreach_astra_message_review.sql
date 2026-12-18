-- Append-only review history for internal campaign drafts; approval does not authorize a send.
create table public.outreach_astra_message_revisions (
 plan_id uuid not null,
 candidate_index integer not null,
 locale text not null,
 version integer not null check(version between 1 and 1000),
 event text not null check(event in ('edit','approve','reject','reopen')),
 review_state text not null check(review_state in ('pending','approved','rejected')),
 subject text not null check(length(subject) between 3 and 160 and subject !~ '[\r\n]'),
 body text not null check(length(body) between 20 and 2000),
 note text check(note is null or length(note) between 5 and 300),
 actor uuid not null references public.profiles(id) on delete restrict,
 created_at timestamptz not null default now(),
 primary key(plan_id,candidate_index,locale,version),
 foreign key(plan_id,candidate_index,locale) references public.outreach_astra_message_drafts(plan_id,candidate_index,locale) on delete restrict,
 check((event='approve' and review_state='approved') or (event='reject' and review_state='rejected' and note is not null) or (event='reopen' and review_state='pending' and note is not null) or (event='edit' and review_state='pending'))
);
alter table public.outreach_astra_message_revisions enable row level security;
revoke all on public.outreach_astra_message_revisions from public,anon,authenticated,service_role;
grant select,insert on public.outreach_astra_message_revisions to service_role;
create index outreach_astra_message_revisions_actor_idx on public.outreach_astra_message_revisions(actor);
create function public.itbmo_astra_message_inbox(p_actor uuid,p_state text,p_locale text,p_offset integer,p_plan uuid)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare result jsonb;
begin
 if not public.itbmo_accounting_admin(p_actor) then return jsonb_build_object('status','forbidden'); end if;
 if p_state is null or p_state not in ('pending','approved','rejected','historical','all') or p_offset is null or p_offset not between 0 and 100000
 or (p_locale is not null and p_locale not in ('es','en','de','fr','pt-BR','it')) then return jsonb_build_object('status','invalid'); end if;
 with base as (
  select d.plan_id,d.candidate_index,d.locale,d.source_url,d.contact_url,d.contact_kind,
   c.name as campaign,p.market,coalesce(src.name,d.source_url) as prospect,
   coalesce(r.version,0) as version,coalesce(r.review_state,'pending') as review_state,
   coalesce(r.subject,d.content->>'subject') as subject,coalesce(r.body,d.content->>'body') as body,
   coalesce(r.created_at,d.finished_at,d.started_at) as updated_at,
   coalesce(c.state in ('draft','active') and p.brief_revision=c.astra_brief_revision and p.market=c.astra_market and p.locale=c.astra_locale
   and p.id=(select p2.id from public.outreach_astra_campaign_plans p2 where p2.campaign_id=c.id and p2.brief_revision=c.astra_brief_revision order by p2.created_at desc,p2.id desc limit 1),false) as current
  from public.outreach_astra_message_drafts d join public.outreach_astra_campaign_plans p on p.id=d.plan_id
  join public.outreach_campaigns c on c.id=p.campaign_id
  left join lateral (select x.* from public.outreach_astra_message_revisions x where x.plan_id=d.plan_id and x.candidate_index=d.candidate_index and x.locale=d.locale order by x.version desc limit 1) r on true
  left join lateral (select item->>'name' name from public.outreach_astra_research_steps s join public.outreach_astra_discovery_runs dr on dr.id=s.run_id cross join lateral jsonb_array_elements(dr.rows) item where s.plan_id=d.plan_id and item->>'source_url'=d.source_url order by s.step limit 1) src on true
  where d.state='complete' and (p_locale is null or d.locale=p_locale) and (p_plan is null or d.plan_id=p_plan)
 ), filtered as (
  select * from base where p_state='all' or (p_state='historical' and not current) or (current and review_state=p_state)
 ), paged as (
  select * from filtered order by updated_at desc,plan_id,candidate_index,locale limit 20 offset p_offset
 )
 select jsonb_build_object('status','ok','rows',coalesce((select jsonb_agg(to_jsonb(paged) order by updated_at desc,plan_id,candidate_index,locale) from paged),'[]'::jsonb),
 'count',(select count(*) from filtered),
 'counts',(select jsonb_build_object('pending',count(*) filter(where current and review_state='pending'),'approved',count(*) filter(where current and review_state='approved'),'rejected',count(*) filter(where current and review_state='rejected'),'historical',count(*) filter(where not current)) from base)) into result;
 return result;
end; $$;
create function public.itbmo_astra_message_history(p_actor uuid,p_plan uuid,p_index integer,p_locale text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare d public.outreach_astra_message_drafts%rowtype; result jsonb;
begin
 if not public.itbmo_accounting_admin(p_actor) then return jsonb_build_object('status','forbidden'); end if;
 select * into d from public.outreach_astra_message_drafts where plan_id=p_plan and candidate_index=p_index and locale=p_locale and state='complete';
 if not found then return jsonb_build_object('status','missing'); end if;
 select jsonb_build_object('status','ok','original',jsonb_build_object('version',0,'event','generated','subject',d.content->>'subject','body',d.content->>'body','actor',d.actor,'actor_name',(select nullif(trim(concat_ws(' ',first_name,last_name)),'') from public.profiles where id=d.actor),'created_at',d.finished_at),
 'rows',coalesce(jsonb_agg(to_jsonb(q) order by version desc),'[]'::jsonb)) into result
 from (select rev.version,rev.event,rev.review_state,rev.subject,rev.body,rev.note,rev.actor,rev.created_at,nullif(trim(concat_ws(' ',pr.first_name,pr.last_name)),'') actor_name from public.outreach_astra_message_revisions rev left join public.profiles pr on pr.id=rev.actor where rev.plan_id=p_plan and rev.candidate_index=p_index and rev.locale=p_locale order by rev.version desc limit 30) q;
 return result;
end; $$;
create function public.itbmo_astra_message_review(p_actor uuid,p_plan uuid,p_index integer,p_locale text,p_version integer,p_event text,p_subject text,p_body text,p_note text,p_confirmed boolean)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare p public.outreach_astra_campaign_plans%rowtype; c public.outreach_campaigns%rowtype; d public.outreach_astra_message_drafts%rowtype; r public.outreach_astra_message_revisions%rowtype;
 v integer; old_state text; next_state text; next_subject text; next_body text;
begin
 if not public.itbmo_accounting_admin(p_actor) then return jsonb_build_object('status','forbidden'); end if;
 if p_version is null or p_version not between 0 and 999 or p_event is null or p_event not in ('edit','approve','reject','reopen') then return jsonb_build_object('status','invalid'); end if;
 select * into p from public.outreach_astra_campaign_plans where id=p_plan;
 if not found then return jsonb_build_object('status','missing'); end if;
 select * into c from public.outreach_campaigns where id=p.campaign_id for update;
 if not found or c.state not in ('draft','active') or c.astra_brief_revision is distinct from p.brief_revision
 or c.astra_market is distinct from p.market or c.astra_locale is distinct from p.locale
 or p.id is distinct from (select id from public.outreach_astra_campaign_plans where campaign_id=c.id and brief_revision=c.astra_brief_revision order by created_at desc,id desc limit 1)
 then return jsonb_build_object('status','campaign_conflict'); end if;
 select * into d from public.outreach_astra_message_drafts where plan_id=p_plan and candidate_index=p_index and locale=p_locale and state='complete' for update;
 if not found then return jsonb_build_object('status','missing'); end if;
 select * into r from public.outreach_astra_message_revisions where plan_id=p_plan and candidate_index=p_index and locale=p_locale order by version desc limit 1;
 v=coalesce(r.version,0);old_state=coalesce(r.review_state,'pending');next_subject=coalesce(r.subject,d.content->>'subject');next_body=coalesce(r.body,d.content->>'body');
 if v<>p_version then return jsonb_build_object('status','conflict'); end if;
 if p_event='edit' then
  if old_state<>'pending' then return jsonb_build_object('status','review_conflict'); end if;
  if p_subject is null or p_body is null or length(trim(p_subject)) not between 3 and 160 or p_subject ~ '[\r\n]' or length(trim(p_body)) not between 20 and 2000 then return jsonb_build_object('status','invalid'); end if;
  next_subject=trim(p_subject);next_body=trim(p_body);next_state='pending';
  if next_subject=coalesce(r.subject,d.content->>'subject') and next_body=coalesce(r.body,d.content->>'body') then return jsonb_build_object('status','no_change'); end if;
 elsif p_event='approve' then
  if old_state<>'pending' or p_confirmed is distinct from true then return jsonb_build_object('status','review_conflict'); end if;
  next_state='approved';
 elsif p_event='reject' then
  if old_state<>'pending' then return jsonb_build_object('status','review_conflict'); end if;next_state='rejected';
 else
  if old_state not in ('approved','rejected') then return jsonb_build_object('status','review_conflict'); end if;next_state='pending';
 end if;
 if p_event in ('reject','reopen') and (p_note is null or length(trim(p_note)) not between 5 and 300) then return jsonb_build_object('status','invalid'); end if;
 insert into public.outreach_astra_message_revisions(plan_id,candidate_index,locale,version,event,review_state,subject,body,note,actor)
 values(p_plan,p_index,p_locale,v+1,p_event,next_state,next_subject,next_body,case when p_event in ('reject','reopen') then trim(p_note) else null end,p_actor);
 return jsonb_build_object('status','ok','version',v+1,'review_state',next_state);
end; $$;
revoke all on function public.itbmo_astra_message_inbox(uuid,text,text,integer,uuid),public.itbmo_astra_message_history(uuid,uuid,integer,text),public.itbmo_astra_message_review(uuid,uuid,integer,text,integer,text,text,text,text,boolean) from public,anon,authenticated,service_role;
grant execute on function public.itbmo_astra_message_inbox(uuid,text,text,integer,uuid),public.itbmo_astra_message_history(uuid,uuid,integer,text),public.itbmo_astra_message_review(uuid,uuid,integer,text,integer,text,text,text,text,boolean) to service_role;
