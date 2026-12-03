create table public.outreach_prospect_profiles(
 source_url text primary key check(char_length(source_url)<=500 and source_url like 'https://%'),
 prospect_id uuid not null references public.outreach_prospects(id),
 channel text not null check(channel in ('youtube','instagram','tiktok','blog','other'))
);
create index outreach_prospect_profiles_prospect on public.outreach_prospect_profiles(prospect_id);
alter table public.outreach_prospect_profiles enable row level security;
revoke all on public.outreach_prospect_profiles from public,anon,authenticated,service_role;
grant select,insert,delete on public.outreach_prospect_profiles to service_role;

alter table public.outreach_prospect_events
  add column action text not null default 'follow' check(action in ('add','follow','link','unlink')),
  add column source_url text;
update public.outreach_prospect_events set action='add' where version=1;

CREATE OR REPLACE FUNCTION public.itbmo_creator_outreach(p_profile uuid, p_action text, p_data jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
 prospect public.outreach_prospects%rowtype;
 rows jsonb;
 profile_link text := p_data->>'source_url';
 max_rows constant integer := 31;
begin
 if not public.itbmo_accounting_admin(p_profile) then return jsonb_build_object('status','forbidden'); end if;
 case p_action
 when 'list' then
   select coalesce(jsonb_agg(to_jsonb(q) order by q.updated_at desc,q.id),'[]'::jsonb) into rows from (
    select op.*, coalesce((
      select jsonb_agg(jsonb_build_object('source_url',extra.source_url,'channel',extra.channel) order by extra.channel,extra.source_url)
      from public.outreach_prospect_profiles extra where extra.prospect_id=op.id
    ),'[]'::jsonb) as profiles from public.outreach_prospects op
    where (nullif(p_data->>'stage','') is null or stage=p_data->>'stage')
      and (nullif(p_data->>'channel','') is null or channel=p_data->>'channel' or exists(
        select 1 from public.outreach_prospect_profiles extra where extra.prospect_id=op.id and extra.channel=p_data->>'channel'))
      and (nullif(p_data->>'country','') is null or country=p_data->>'country')
      and (nullif(p_data->>'language','') is null or language=p_data->>'language')
      and (nullif(p_data->>'minimum','') is null or audience >= (p_data->>'minimum')::bigint)
      and (strpos(lower(concat_ws(' ',name,topic,source_url)), lower(coalesce(p_data->>'search','')))>0 or coalesce(p_data->>'search','')='' or exists(
        select 1 from public.outreach_prospect_profiles extra where extra.prospect_id=op.id
          and strpos(lower(extra.source_url),lower(p_data->>'search'))>0))
    order by updated_at desc,id limit max_rows offset coalesce((p_data->>'offset')::integer,0)
   ) q;
   return jsonb_build_object('status','ok','rows',rows);
 when 'history' then
   select coalesce(jsonb_agg(to_jsonb(q) order by q.version desc),'[]'::jsonb) into rows from (
    select ev.version,ev.created_at,ev.stage,ev.note,ev.next_on,ev.action,ev.source_url,concat_ws(' ',p.first_name,p.last_name) as author
    from public.outreach_prospect_events ev join public.profiles p on p.id=ev.actor
    where prospect_id=(p_data->>'id')::uuid order by ev.version desc limit 30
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