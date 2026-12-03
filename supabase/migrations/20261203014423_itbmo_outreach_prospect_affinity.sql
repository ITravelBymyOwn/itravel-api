create table public.outreach_assessments (
  prospect_id uuid not null references public.outreach_prospects(id),
  version integer not null,
  topic_fit smallint not null check(topic_fit between 0 and 3),
  audience_fit smallint not null check(audience_fit between 0 and 3),
  content_quality smallint not null check(content_quality between 0 and 3),
  integration_fit smallint not null check(integration_fit between 0 and 3),
  evidence text not null check(char_length(btrim(evidence)) between 10 and 600),
  score smallint generated always as (topic_fit+audience_fit+content_quality+integration_fit) stored,
  primary key(prospect_id,version),
  foreign key(prospect_id,version) references public.outreach_prospect_events(prospect_id,version) deferrable initially deferred
);
alter table public.outreach_assessments enable row level security;
revoke all on public.outreach_assessments from public,anon,authenticated,service_role;
grant select,insert on public.outreach_assessments to service_role;
alter table public.outreach_prospect_events drop constraint outreach_prospect_events_action_check;
alter table public.outreach_prospect_events add constraint outreach_prospect_events_action_check
  check(action in ('add','follow','link','unlink','assess'));

CREATE OR REPLACE FUNCTION public.itbmo_creator_outreach(p_profile uuid, p_action text, p_data jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
 prospect public.outreach_prospects%rowtype;
 rows jsonb;
 rank_affinity boolean := p_data->>'order'='affinity';
 profile_link text := p_data->>'source_url';
 max_rows constant integer := 31;
begin
 if not public.itbmo_accounting_admin(p_profile) then return jsonb_build_object('status','forbidden'); end if;
 case p_action
 when 'list' then
   select coalesce(jsonb_agg(to_jsonb(q) order by case when rank_affinity then q.affinity_score end desc nulls last,q.updated_at desc,q.id),'[]'::jsonb) into rows from (
    select op.*,a.score as affinity_score,to_jsonb(a) as affinity, coalesce((
      select jsonb_agg(jsonb_build_object('source_url',extra.source_url,'channel',extra.channel) order by extra.channel,extra.source_url)
      from public.outreach_prospect_profiles extra where extra.prospect_id=op.id
    ),'[]'::jsonb) as profiles from public.outreach_prospects op
    left join lateral (select r.topic_fit,r.audience_fit,r.content_quality,r.integration_fit,r.evidence,r.score from public.outreach_assessments r
      where r.prospect_id=op.id order by r.version desc limit 1) a on true
    where (nullif(p_data->>'stage','') is null or stage=p_data->>'stage')
      and (nullif(p_data->>'channel','') is null or channel=p_data->>'channel' or exists(
        select 1 from public.outreach_prospect_profiles extra where extra.prospect_id=op.id and extra.channel=p_data->>'channel'))
      and (nullif(p_data->>'country','') is null or country=p_data->>'country')
      and (nullif(p_data->>'language','') is null or language=p_data->>'language')
      and (nullif(p_data->>'min_affinity','') is null or a.score >= (p_data->>'min_affinity')::integer)
      and (nullif(p_data->>'minimum','') is null or audience >= (p_data->>'minimum')::bigint)
      and (strpos(lower(concat_ws(' ',name,topic,source_url)), lower(coalesce(p_data->>'search','')))>0 or coalesce(p_data->>'search','')='' or exists(
        select 1 from public.outreach_prospect_profiles extra where extra.prospect_id=op.id
          and strpos(lower(extra.source_url),lower(p_data->>'search'))>0))
    order by case when rank_affinity then a.score end desc nulls last,op.updated_at desc,op.id limit max_rows offset coalesce((p_data->>'offset')::integer,0)
   ) q;
   return jsonb_build_object('status','ok','rows',rows);
 when 'history' then
   select coalesce(jsonb_agg(to_jsonb(q) order by q.version desc),'[]'::jsonb) into rows from (
    select ev.version,ev.created_at,ev.stage,ev.note,ev.next_on,ev.action,ev.source_url,r.score as affinity_score,r.evidence as assessment_evidence,concat_ws(' ',p.first_name,p.last_name) as author
    from public.outreach_prospect_events ev join public.profiles p on p.id=ev.actor
    left join public.outreach_assessments r on r.prospect_id=ev.prospect_id and r.version=ev.version
    where ev.prospect_id=(p_data->>'id')::uuid order by ev.version desc limit 30
   ) q;
   return jsonb_build_object('status','ok','rows',rows);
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
   case when p_action in ('link','unlink') then profile_link end);
 return jsonb_build_object('status','saved','id',prospect.id);
end;
$function$
;