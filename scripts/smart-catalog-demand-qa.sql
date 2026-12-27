-- ITBMO QA ONLY. Review and apply via the QA migration mechanism before wiring the API.
-- Do not apply to production until a separate promotion is approved.
create table public.smart_catalog_demand_cache (
  city_id text not null references public.smart_catalog_cities(id) on delete cascade,
  request_key text not null check (request_key ~ '^[a-f0-9]{64}$'),
  kind text not null check (kind in ('city','place')),
  reserved_at timestamptz not null default now(),
  lease uuid not null default gen_random_uuid(),
  state text not null default 'reserved' check (state in ('reserved','complete','failed')),
  result jsonb,
  primary key(city_id,request_key)
);
create index smart_catalog_demand_cache_reserved_idx on public.smart_catalog_demand_cache(reserved_at);
create table public.smart_catalog_demand_items (
  city_id text not null references public.smart_catalog_cities(id) on delete cascade,
  qid text not null check(qid ~ '^Q[1-9][0-9]*$'),
  city_qid text not null check(city_qid ~ '^Q[1-9][0-9]*$'),
  country_qid text not null check(country_qid ~ '^Q[1-9][0-9]*$'),
  candidate jsonb not null,
  status text not null default 'review' check(status in ('review','integrated','needs_review')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key(city_id,qid)
);
alter table public.smart_catalog_demand_cache enable row level security;
alter table public.smart_catalog_demand_items enable row level security;
revoke all on public.smart_catalog_demand_cache, public.smart_catalog_demand_items from public, anon, authenticated;
grant select,insert,update,delete on public.smart_catalog_demand_cache,public.smart_catalog_demand_items to service_role;
create function public.smart_catalog_demand_reserve(p_city text,p_key text,p_kind text) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare r public.smart_catalog_demand_cache%rowtype;
begin
  if p_key is null or p_key !~ '^[a-f0-9]{64}$' or p_kind is null or p_kind not in ('city','place') or not exists(select 1 from public.smart_catalog_cities where id=p_city) then return jsonb_build_object('status','invalid'); end if;
  perform pg_catalog.pg_advisory_xact_lock(51408194);
  delete from public.smart_catalog_demand_cache where reserved_at<now()-interval '7 days';
  select * into r from public.smart_catalog_demand_cache where city_id=p_city and request_key=p_key;
  if found and r.reserved_at>now()-interval '24 hours' then
    if r.state='complete' then return jsonb_build_object('status','cached','result',r.result); end if;
    return jsonb_build_object('status','pending');
  end if;
  if (select count(*) from public.smart_catalog_demand_cache where reserved_at>=date_trunc('day',now()))>=24 then return jsonb_build_object('status','budget_wait'); end if;
  if (select count(*) from public.smart_catalog_demand_cache where city_id=p_city and reserved_at>now()-interval '24 hours')>=3 then return jsonb_build_object('status','city_wait'); end if;
  insert into public.smart_catalog_demand_cache(city_id,request_key,kind) values(p_city,p_key,p_kind)
  on conflict(city_id,request_key) do update set reserved_at=now(),lease=gen_random_uuid(),state='reserved',result=null,kind=p_kind
  returning * into r;
  return jsonb_build_object('status','reserved','lease',r.lease);
end;
$$;
create function public.smart_catalog_demand_finish(p_city text,p_key text,p_lease uuid,p_result jsonb) returns text
language plpgsql security invoker set search_path='' as $$
declare r public.smart_catalog_demand_cache%rowtype; item jsonb; cq text; coq text;
begin
  select * into r from public.smart_catalog_demand_cache where city_id=p_city and request_key=p_key and lease=p_lease and state='reserved' for update;
  if not found then return 'stale'; end if;
  if p_result is null or jsonb_typeof(p_result)<>'object' or length(p_result::text)>250000 or coalesce(p_result->>'status','') not in ('research_ready','no_candidates','unresolved','unavailable') or jsonb_typeof(p_result->'candidates') is distinct from 'array' or jsonb_array_length(p_result->'candidates')>8 then return 'invalid'; end if;
  cq:=p_result->>'cityQid'; coq:=p_result->>'countryQid';
  for item in select value from jsonb_array_elements(p_result->'candidates') loop
    if cq ~ '^Q[1-9][0-9]*$' and coq ~ '^Q[1-9][0-9]*$' and item->>'qid' ~ '^Q[1-9][0-9]*$'
      and item->>'source'='https://www.wikidata.org/wiki/'||(item->>'qid')
      and item#>>'{cardDraft,planningDraft,identity,cityQid}'=cq and item#>>'{cardDraft,planningDraft,identity,countryQid}'=coq
      and item#>>'{cardDraft,planningDraft,identity,locationStatus}'='source_supported' then
      insert into public.smart_catalog_demand_items(city_id,qid,city_qid,country_qid,candidate) values(p_city,item->>'qid',cq,coq,item)
      on conflict(city_id,qid) do nothing;
    end if;
  end loop;
  update public.smart_catalog_demand_cache set state=case when p_result->>'status'='unavailable' then 'failed' else 'complete' end,result=p_result-'candidates' where city_id=p_city and request_key=p_key;
  return 'complete';
end;
$$;
revoke execute on function public.smart_catalog_demand_reserve(text,text,text) from public,anon,authenticated;
revoke execute on function public.smart_catalog_demand_finish(text,text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.smart_catalog_demand_reserve(text,text,text),public.smart_catalog_demand_finish(text,text,uuid,jsonb) to service_role;
