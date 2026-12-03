alter table public.outreach_prospects add column merged_into uuid references public.outreach_prospects(id) check(merged_into<>id);
create index outreach_prospects_merged_idx on public.outreach_prospects(merged_into) where merged_into is not null;
create table public.outreach_activity(
 id uuid primary key default gen_random_uuid(),
 prospect_id uuid not null references public.outreach_prospects(id),
 actor uuid not null references public.profiles(id),
 campaign text check(char_length(campaign)<=100),
 kind text not null check(kind in ('draft','sent','reply','negotiation','demo','invitation')),
 medium text not null check(medium in ('email','instagram','tiktok','youtube','other')),
 locale text not null check(locale in ('es','en','de','fr','pt-BR','it','other')),
 body text not null check(char_length(body) between 3 and 4000),
 logged_at timestamptz not null default now()
);
create index outreach_activity_prospect_idx on public.outreach_activity(prospect_id,logged_at desc);
alter table public.outreach_activity enable row level security;
revoke all on public.outreach_activity from public,anon,authenticated,service_role;
grant select,insert on public.outreach_activity to service_role;
alter table public.outreach_prospect_events drop constraint outreach_prospect_events_action_check;
alter table public.outreach_prospect_events add constraint outreach_prospect_events_action_check
  check(action in ('add','follow','link','unlink','assess','merge','separate','activity_add'));
CREATE OR REPLACE FUNCTION public.itbmo_creator_outreach(p_profile uuid, p_action text, p_data jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
 prospect public.outreach_prospects%rowtype;
 donor public.outreach_prospects%rowtype;
 source_id uuid;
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
      select ac.id,ac.campaign,ac.kind,ac.medium,ac.locale,ac.body,ac.logged_at,p.name as prospect_name
      from public.outreach_activity ac join public.outreach_prospects p on p.id=ac.prospect_id
      where p.id=(p_data->>'id')::uuid or p.merged_into=(p_data->>'id')::uuid
      order by ac.logged_at desc,ac.id limit 50
   ) q;
   return jsonb_build_object('status','ok','rows',rows);
 when 'activity_add' then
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