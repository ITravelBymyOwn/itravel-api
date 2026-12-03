create table public.outreach_campaigns (
 id uuid primary key default gen_random_uuid(),
 name text not null check(char_length(name) between 2 and 100),
 goal text check(char_length(goal)<=300),
 state text not null default 'draft' check(state in ('draft','active','paused','closed')),
 version integer not null default 1,
 changed_by uuid references public.profiles(id),
 updated_at timestamptz not null default now()
);
create unique index outreach_campaigns_name_key on public.outreach_campaigns (lower(name));
insert into public.outreach_campaigns(name)
 select min(campaign) from public.outreach_activity where char_length(campaign) between 2 and 100 group by lower(campaign);
create table public.outreach_conversions (
 id uuid primary key default gen_random_uuid(),
 prospect_id uuid not null references public.outreach_prospects(id),
 creator_id uuid not null references public.creator_partners(id),
 linked_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now(),
 revoked_at timestamptz,
 revoked_by uuid references public.profiles(id)
);
create unique index outreach_conversions_active_prospect on public.outreach_conversions(prospect_id) where revoked_at is null;
create unique index outreach_conversions_active_creator on public.outreach_conversions(creator_id) where revoked_at is null;
create table public.outreach_draft_approvals (
 activity_id uuid primary key references public.outreach_activity(id),
 approved_by uuid not null references public.profiles(id),
 approved_at timestamptz not null default now()
);
alter table public.outreach_campaigns enable row level security;
alter table public.outreach_conversions enable row level security;
alter table public.outreach_draft_approvals enable row level security;
revoke all on public.outreach_campaigns,public.outreach_conversions,public.outreach_draft_approvals from public,anon,authenticated,service_role;
grant select,insert,update on public.outreach_campaigns,public.outreach_conversions to service_role;
grant select,insert on public.outreach_draft_approvals to service_role;
alter table public.outreach_prospect_events drop constraint outreach_prospect_events_action_check;
alter table public.outreach_prospect_events add constraint outreach_prospect_events_action_check
  check(action in ('add','follow','link','unlink','assess','merge','separate','activity_add','conversion_link','conversion_revoke','approval'));
CREATE OR REPLACE FUNCTION public.itbmo_creator_outreach(p_profile uuid, p_action text, p_data jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
 prospect public.outreach_prospects%rowtype;
 donor public.outreach_prospects%rowtype;
 source_id uuid;
 campaign_row public.outreach_campaigns%rowtype;
 partner public.creator_partners%rowtype;
 conversion public.outreach_conversions%rowtype;
 draft_id uuid;
 rows jsonb;
 rank_affinity boolean := p_data->>'order'='affinity';
 profile_link text := p_data->>'source_url';
 max_rows constant integer := 31;
begin
 if not public.itbmo_accounting_admin(p_profile) then return jsonb_build_object('status','forbidden'); end if;
 if p_action in ('follow','assess','link','unlink','activity_add') and
   exists(select 1 from public.outreach_prospects where id=(p_data->>'id')::uuid and merged_into is not null)
   then return jsonb_build_object('status','conflict'); end if;
 case p_action
 when 'campaign_list' then
   with activity as (
     select lower(ac.campaign) as campaign_key,ac.kind,coalesce(p.merged_into,p.id) as root_id
     from public.outreach_activity ac join public.outreach_prospects p on p.id=ac.prospect_id where ac.campaign is not null
   ), stats as (
     select campaign_key,count(*) as activities,count(distinct root_id) as prospects,
       count(distinct root_id) filter(where kind='sent') as contacted,
       count(distinct root_id) filter(where kind='reply') as replied,
       count(distinct root_id) filter(where kind='demo') as demos,
       count(distinct root_id) filter(where kind='invitation') as invited
     from activity group by campaign_key
   ), enrolled as (
     select distinct coalesce(p.merged_into,p.id) as root_id
     from public.outreach_conversions c join public.outreach_prospects p on p.id=c.prospect_id where c.revoked_at is null
   ), conversions as (
     select a.campaign_key,count(distinct a.root_id) as converted from activity a join enrolled e using(root_id) group by a.campaign_key
   )
   select coalesce(jsonb_agg(to_jsonb(q) order by q.updated_at desc,q.id),'[]'::jsonb) into rows from (
     select c.*,coalesce(st.activities,0) as activities,coalesce(st.prospects,0) as prospects,
       coalesce(st.contacted,0) as contacted,coalesce(st.replied,0) as replied,coalesce(st.demos,0) as demos,
       coalesce(st.invited,0) as invited,coalesce(cv.converted,0) as converted
     from public.outreach_campaigns c left join stats st on st.campaign_key=lower(c.name)
     left join conversions cv on cv.campaign_key=lower(c.name)
     order by c.updated_at desc,c.id limit 51 offset coalesce((p_data->>'offset')::integer,0)
   ) q;
   return jsonb_build_object('status','ok','rows',rows);
 when 'campaign_add' then
   insert into public.outreach_campaigns(name,goal,changed_by) values(btrim(p_data->>'name'),nullif(btrim(p_data->>'goal'),''),p_profile)
   on conflict ((lower(name))) do nothing returning * into campaign_row;
   if not found then return jsonb_build_object('status','duplicate'); end if;
   return jsonb_build_object('status','saved','id',campaign_row.id);
 when 'campaign_update' then
   update public.outreach_campaigns set state=p_data->>'state',version=version+1,updated_at=now(),changed_by=p_profile
     where id=(p_data->>'id')::uuid and version=(p_data->>'version')::integer returning * into campaign_row;
   if not found then return jsonb_build_object('status','conflict'); end if;
   return jsonb_build_object('status','saved','id',campaign_row.id);
 when 'conversion_read' then
   select coalesce(jsonb_agg(to_jsonb(q) order by q.created_at desc,q.id),'[]'::jsonb) into rows from (
      select c.id,c.created_at,c.revoked_at,p.name as prospect_name,cp.display_name,cp.creator_code,cp.status as partner_status
      from public.outreach_conversions c join public.outreach_prospects p on p.id=c.prospect_id
      join public.creator_partners cp on cp.id=c.creator_id
      where p.id=(p_data->>'id')::uuid or p.merged_into=(p_data->>'id')::uuid
      order by c.created_at desc,c.id limit 30
   ) q;
   return jsonb_build_object('status','ok','rows',rows);
 when 'conversion_match' then
   select * into partner from public.creator_partners where upper(creator_code)=p_data->>'code' and profile_id is not null;
   if not found then return jsonb_build_object('status','partner_missing'); end if;
   return jsonb_build_object('status','preview','partner_name',partner.display_name,'code',partner.creator_code,
      'partner_status',partner.status);
 when 'conversion_link','conversion_revoke','approval' then
   select * into prospect from public.outreach_prospects where id=(p_data->>'id')::uuid and merged_into is null
     and version=(p_data->>'version')::integer for update;
   if not found then return jsonb_build_object('status','conflict'); end if;
   if p_action='conversion_link' then
     select * into partner from public.creator_partners where upper(creator_code)=p_data->>'code' and profile_id is not null for share;
     if not found then return jsonb_build_object('status','partner_missing'); end if;
     if exists(select 1 from public.outreach_conversions c join public.outreach_prospects p on p.id=c.prospect_id
       where (p.id=prospect.id or p.merged_into=prospect.id) and c.revoked_at is null) then
       return jsonb_build_object('status','conversion_exists'); end if;
     insert into public.outreach_conversions(prospect_id,creator_id,linked_by) values(prospect.id,partner.id,p_profile)
       on conflict do nothing returning * into conversion;
     if not found then return jsonb_build_object('status','conversion_exists'); end if;
   elsif p_action='conversion_revoke' then
     update public.outreach_conversions c set revoked_at=now(),revoked_by=p_profile where c.id=(p_data->>'conversion_id')::uuid
       and c.revoked_at is null and exists(select 1 from public.outreach_prospects p where p.id=c.prospect_id
       and (p.id=prospect.id or p.merged_into=prospect.id)) returning * into conversion;
     if not found then return jsonb_build_object('status','conflict'); end if;
   else
     draft_id:=(p_data->>'draft_id')::uuid;
     if not exists(select 1 from public.outreach_activity where id=draft_id and prospect_id=prospect.id and kind='draft')
       then return jsonb_build_object('status','conflict'); end if;
     insert into public.outreach_draft_approvals(activity_id,approved_by) values(draft_id,p_profile) on conflict do nothing;
     if not found then return jsonb_build_object('status','conflict'); end if;
   end if;
   update public.outreach_prospects set version=version+1,updated_at=now() where id=prospect.id returning * into prospect;
 when 'list' then
   select coalesce(jsonb_agg(to_jsonb(q) order by case when rank_affinity then q.affinity_score end desc nulls last,q.updated_at desc,q.id),'[]'::jsonb) into rows from (
    select op.*,coalesce((
      select jsonb_agg(jsonb_build_object('id',m.id,'name',m.name,'source_url',m.source_url,'channel',m.channel,
        'note',m.note,'stage',m.stage,'next_on',m.next_on) order by m.name,m.id)
      from public.outreach_prospects m where m.merged_into=op.id
    ),'[]'::jsonb) as merged_profiles,a.score as affinity_score,to_jsonb(a) as affinity, coalesce((
      select jsonb_agg(jsonb_build_object('source_url',extra.source_url,'channel',extra.channel) order by extra.channel,extra.source_url)
      from public.outreach_prospect_profiles extra where extra.prospect_id=op.id
    ),'[]'::jsonb) as profiles from public.outreach_prospects op
    left join lateral (select r.topic_fit,r.audience_fit,r.content_quality,r.integration_fit,r.evidence,r.score from public.outreach_assessments r
      where r.prospect_id=op.id order by r.version desc limit 1) a on true
    where op.merged_into is null
      and (nullif(p_data->>'campaign','') is null or exists(
        select 1 from public.outreach_activity ac join public.outreach_prospects cp on cp.id=ac.prospect_id
        where (cp.id=op.id or cp.merged_into=op.id) and lower(ac.campaign)=lower(p_data->>'campaign')))
      and (nullif(p_data->>'stage','') is null or stage=p_data->>'stage')
      and (nullif(p_data->>'channel','') is null or channel=p_data->>'channel' or exists(
        select 1 from public.outreach_prospect_profiles extra where extra.prospect_id=op.id and extra.channel=p_data->>'channel')
        or exists(select 1 from public.outreach_prospects m left join public.outreach_prospect_profiles ep on ep.prospect_id=m.id
          where m.merged_into=op.id and (m.channel=p_data->>'channel' or ep.channel=p_data->>'channel')))
      and (nullif(p_data->>'country','') is null or country=p_data->>'country')
      and (nullif(p_data->>'language','') is null or language=p_data->>'language')
      and (nullif(p_data->>'min_affinity','') is null or a.score >= (p_data->>'min_affinity')::integer)
      and (nullif(p_data->>'minimum','') is null or audience >= (p_data->>'minimum')::bigint)
      and (strpos(lower(concat_ws(' ',name,topic,source_url)), lower(coalesce(p_data->>'search','')))>0 or coalesce(p_data->>'search','')='' or exists(
        select 1 from public.outreach_prospect_profiles extra where extra.prospect_id=op.id
          and strpos(lower(extra.source_url),lower(p_data->>'search'))>0) or exists(
        select 1 from public.outreach_prospects m left join public.outreach_prospect_profiles ep on ep.prospect_id=m.id
          where m.merged_into=op.id and strpos(lower(concat_ws(' ',m.name,m.source_url,ep.source_url)),lower(p_data->>'search'))>0))
    order by case when rank_affinity then a.score end desc nulls last,op.updated_at desc,op.id limit max_rows offset coalesce((p_data->>'offset')::integer,0)
   ) q;
   return jsonb_build_object('status','ok','rows',rows);
 when 'history' then
   select coalesce(jsonb_agg(to_jsonb(q) order by q.created_at desc,q.event_id desc),'[]'::jsonb) into rows from (
    select ev.id as event_id,owner.name as prospect_name,ev.version,ev.created_at,ev.stage,ev.note,ev.next_on,ev.action,ev.source_url,r.score as affinity_score,r.evidence as assessment_evidence,concat_ws(' ',p.first_name,p.last_name) as author
    from public.outreach_prospect_events ev join public.profiles p on p.id=ev.actor
    left join public.outreach_assessments r on r.prospect_id=ev.prospect_id and r.version=ev.version
    join public.outreach_prospects owner on owner.id=ev.prospect_id
    where owner.id=(p_data->>'id')::uuid or owner.merged_into=(p_data->>'id')::uuid order by ev.created_at desc,ev.id desc limit 30
   ) q;
   return jsonb_build_object('status','ok','rows',rows);
 when 'merge_preview','merge','separate' then
   source_id:=(p_data->>'source_id')::uuid;
   if source_id=(p_data->>'id')::uuid then return jsonb_build_object('status','invalid'); end if;
   if p_action<>'merge_preview' then
     perform 1 from public.outreach_prospects where id in (source_id,(p_data->>'id')::uuid) order by id for update;
   end if;
   select * into prospect from public.outreach_prospects where id=(p_data->>'id')::uuid;
   select * into donor from public.outreach_prospects where id=source_id;
   if prospect.id is null or donor.id is null or prospect.merged_into is not null
      or prospect.version is distinct from (p_data->>'version')::integer then return jsonb_build_object('status','conflict'); end if;
   if p_action='separate' then
     if donor.merged_into is distinct from prospect.id then return jsonb_build_object('status','conflict'); end if;
   else
     if donor.merged_into is not null or exists(select 1 from public.outreach_prospects where merged_into=donor.id) then
       return jsonb_build_object('status','merge_group'); end if;
     if exists(select 1 from public.outreach_conversions c where c.prospect_id=donor.id and c.revoked_at is null)
       and exists(select 1 from public.outreach_conversions c join public.outreach_prospects p on p.id=c.prospect_id
       where (p.id=prospect.id or p.merged_into=prospect.id) and c.revoked_at is null)
       then return jsonb_build_object('status','conversion_exists'); end if;
     if p_action='merge_preview' then return jsonb_build_object('status','preview','source_id',donor.id,
       'source_version',donor.version,'source_name',donor.name,'source_url',donor.source_url,'source_note',donor.note,
       'target_name',prospect.name); end if;
     if donor.version is distinct from (p_data->>'source_version')::integer then return jsonb_build_object('status','conflict'); end if;
   end if;
   update public.outreach_prospects set merged_into=case when p_action='merge' then prospect.id end,
     version=version+1,updated_at=now() where id=donor.id;
   update public.outreach_prospects set version=version+1,updated_at=now() where id=prospect.id returning * into prospect;
   profile_link:=donor.source_url;
 when 'activity_list' then
   select coalesce(jsonb_agg(to_jsonb(q) order by q.logged_at desc,q.id),'[]'::jsonb) into rows from (
      select ac.id,ac.campaign,ac.kind,ac.medium,ac.locale,ac.body,ac.logged_at,p.name as prospect_name,ap.approved_at,p.id=(p_data->>'id')::uuid as editable
      from public.outreach_activity ac join public.outreach_prospects p on p.id=ac.prospect_id
      left join public.outreach_draft_approvals ap on ap.activity_id=ac.id
      where p.id=(p_data->>'id')::uuid or p.merged_into=(p_data->>'id')::uuid
      order by ac.logged_at desc,ac.id limit 50
   ) q;
   return jsonb_build_object('status','ok','rows',rows);
 when 'activity_add' then
   if nullif(btrim(p_data->>'campaign'),'') is not null and not exists(
     select 1 from public.outreach_campaigns c where lower(c.name)=lower(btrim(p_data->>'campaign')))
     then return jsonb_build_object('status','campaign_missing'); end if;
   update public.outreach_prospects set version=version+1,updated_at=now()
   where id=(p_data->>'id')::uuid and version=(p_data->>'version')::integer and merged_into is null returning * into prospect;
   if not found then return jsonb_build_object('status','conflict'); end if;
   insert into public.outreach_activity(prospect_id,actor,campaign,kind,medium,locale,body)
   values(prospect.id,p_profile,nullif(btrim(p_data->>'campaign'),''),p_data->>'kind',p_data->>'medium',p_data->>'locale',btrim(p_data->>'body'));
 when 'add' then
   perform pg_advisory_xact_lock(hashtextextended('outreach-profile:'||profile_link,0));
   if exists(select 1 from public.outreach_prospect_profiles where source_url=profile_link)
      then return jsonb_build_object('status','duplicate'); end if;
   insert into public.outreach_prospects(name,channel,source_url,country,language,topic,audience,note)
   values(p_data->>'name',p_data->>'channel',p_data->>'source_url',p_data->>'country',p_data->>'language',p_data->>'topic',
    (p_data->>'audience')::bigint,p_data->>'note')
   on conflict(source_url) do nothing returning * into prospect;
   if not found then return jsonb_build_object('status','duplicate'); end if;
 when 'link' then
   perform pg_advisory_xact_lock(hashtextextended('outreach-profile:'||profile_link,0));
   select * into prospect from public.outreach_prospects
   where id=(p_data->>'id')::uuid and version=(p_data->>'version')::integer for update;
   if not found then return jsonb_build_object('status','conflict'); end if;
   if exists(select 1 from public.outreach_prospects where source_url=profile_link)
     or exists(select 1 from public.outreach_prospect_profiles where source_url=profile_link)
     then return jsonb_build_object('status','duplicate'); end if;
   if (select count(*) from public.outreach_prospect_profiles where prospect_id=prospect.id)>=12
     then return jsonb_build_object('status','profiles_limit'); end if;
   insert into public.outreach_prospect_profiles(prospect_id,source_url,channel)
      values(prospect.id,profile_link,p_data->>'channel');
   update public.outreach_prospects set version=version+1,updated_at=now() where id=prospect.id returning * into prospect;
 when 'unlink' then
   perform pg_advisory_xact_lock(hashtextextended('outreach-profile:'||profile_link,0));
   select * into prospect from public.outreach_prospects
   where id=(p_data->>'id')::uuid and version=(p_data->>'version')::integer for update;
   if not found then return jsonb_build_object('status','conflict'); end if;
   delete from public.outreach_prospect_profiles where prospect_id=prospect.id and source_url=profile_link;
   if not found then return jsonb_build_object('status','conflict'); end if;
   update public.outreach_prospects set version=version+1,updated_at=now() where id=prospect.id returning * into prospect;
 when 'assess' then
   if not coalesce((p_data->>'topic_fit') ~ '^[0-3]$' and (p_data->>'audience_fit') ~ '^[0-3]$'
      and (p_data->>'content_quality') ~ '^[0-3]$' and (p_data->>'integration_fit') ~ '^[0-3]$'
      and char_length(btrim(p_data->>'evidence')) between 10 and 600,false)
      then return jsonb_build_object('status','invalid'); end if;
   update public.outreach_prospects set version=version+1,updated_at=now()
   where id=(p_data->>'id')::uuid and version=(p_data->>'version')::integer returning * into prospect;
   if not found then return jsonb_build_object('status','conflict'); end if;
   insert into public.outreach_assessments(prospect_id,version,topic_fit,audience_fit,content_quality,integration_fit,evidence)
     values(prospect.id,prospect.version,(p_data->>'topic_fit')::smallint,(p_data->>'audience_fit')::smallint,
       (p_data->>'content_quality')::smallint,(p_data->>'integration_fit')::smallint,btrim(p_data->>'evidence'));
 when 'follow' then
   update public.outreach_prospects
   set stage=p_data->>'stage',note=p_data->>'note',next_on=(p_data->>'next_on')::date,version=version+1,updated_at=now()
   where id=(p_data->>'id')::uuid and version=(p_data->>'version')::integer returning * into prospect;
   if not found then return jsonb_build_object('status','conflict'); end if;
 else return jsonb_build_object('status','invalid');
 end case;
 insert into public.outreach_prospect_events(prospect_id,actor,stage,note,next_on,version,action,source_url)
 values(prospect.id,p_profile,prospect.stage,prospect.note,prospect.next_on,prospect.version,p_action,
   case when p_action in ('link','unlink','merge','separate') then profile_link end);
 return jsonb_build_object('status','saved','id',prospect.id);
end;
$function$
;