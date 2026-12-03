create table public.outreach_prospects (
 id uuid primary key default gen_random_uuid(),
 name text not null check(char_length(name) between 2 and 100),
 channel text not null check(channel in ('youtube','instagram','tiktok','blog','other')),
 source_url text not null unique check(char_length(source_url)<=500 and source_url like 'https://%'),
 country text check(country ~ '^[A-Z]{2}$'),
 language text check(language in ('es','en','de','fr','pt-BR','it','other')),
 topic text check(char_length(topic)<=120),
 audience bigint check(audience between 0 and 10000000000),
 stage text not null default 'new' check(stage in ('new','reviewing','shortlisted','archived')),
 next_on date,
 note text check(char_length(note)<=600),
 version integer not null default 1,
 updated_at timestamptz not null default now()
);
create table public.outreach_prospect_events (
 id bigint generated always as identity primary key,
 prospect_id uuid not null references public.outreach_prospects(id),
 actor uuid not null references public.profiles(id),
 created_at timestamptz not null default now(),
 stage text not null,
 note text,
 next_on date,
 version integer not null,
 unique(prospect_id,version)
);
alter table public.outreach_prospects enable row level security;
alter table public.outreach_prospect_events enable row level security;
revoke all on public.outreach_prospects,public.outreach_prospect_events from public,anon,authenticated,service_role;
grant select,insert,update on public.outreach_prospects to service_role;
grant select,insert on public.outreach_prospect_events to service_role;
grant usage on sequence public.outreach_prospect_events_id_seq to service_role;

create function public.itbmo_creator_outreach(p_profile uuid,p_action text,p_data jsonb default '{}'::jsonb)
returns jsonb language plpgsql set search_path to '' as $$
declare
 prospect public.outreach_prospects%rowtype;
 rows jsonb;
 max_rows constant integer := 31;
begin
 if not public.itbmo_accounting_admin(p_profile) then return jsonb_build_object('status','forbidden'); end if;
 case p_action
 when 'list' then
   select coalesce(jsonb_agg(to_jsonb(q) order by q.updated_at desc,q.id),'[]'::jsonb) into rows from (
    select * from public.outreach_prospects
    where (nullif(p_data->>'stage','') is null or stage=p_data->>'stage')
      and (nullif(p_data->>'channel','') is null or channel=p_data->>'channel')
      and (nullif(p_data->>'country','') is null or country=p_data->>'country')
      and (nullif(p_data->>'language','') is null or language=p_data->>'language')
      and (nullif(p_data->>'minimum','') is null or audience >= (p_data->>'minimum')::bigint)
      and (strpos(lower(concat_ws(' ',name,topic,source_url)), lower(coalesce(p_data->>'search','')))>0 or coalesce(p_data->>'search','')='')
    order by updated_at desc,id limit max_rows offset coalesce((p_data->>'offset')::integer,0)
   ) q;
   return jsonb_build_object('status','ok','rows',rows);
 when 'history' then
   select coalesce(jsonb_agg(to_jsonb(q) order by q.version desc),'[]'::jsonb) into rows from (
    select ev.version,ev.created_at,ev.stage,ev.note,ev.next_on,concat_ws(' ',p.first_name,p.last_name) as author
    from public.outreach_prospect_events ev join public.profiles p on p.id=ev.actor
    where prospect_id=(p_data->>'id')::uuid order by ev.version desc limit 30
   ) q;
   return jsonb_build_object('status','ok','rows',rows);
 when 'add' then
   insert into public.outreach_prospects(name,channel,source_url,country,language,topic,audience,note)
   values(p_data->>'name',p_data->>'channel',p_data->>'source_url',p_data->>'country',p_data->>'language',p_data->>'topic',
    (p_data->>'audience')::bigint,p_data->>'note')
   on conflict(source_url) do nothing returning * into prospect;
   if not found then return jsonb_build_object('status','duplicate'); end if;
 when 'follow' then
   update public.outreach_prospects
   set stage=p_data->>'stage',note=p_data->>'note',next_on=(p_data->>'next_on')::date,version=version+1,updated_at=now()
   where id=(p_data->>'id')::uuid and version=(p_data->>'version')::integer returning * into prospect;
   if not found then return jsonb_build_object('status','conflict'); end if;
 else return jsonb_build_object('status','invalid');
 end case;
 insert into public.outreach_prospect_events(prospect_id,actor,stage,note,next_on,version)
 values(prospect.id,p_profile,prospect.stage,prospect.note,prospect.next_on,prospect.version);
 return jsonb_build_object('status','saved','id',prospect.id);
end;
$$;
revoke all on function public.itbmo_creator_outreach(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.itbmo_creator_outreach(uuid,text,jsonb) to service_role;
