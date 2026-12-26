-- Server-only research backlog. A task is never a verified anchor/access record.
create table public.mobility_research_queue (
 city_id text not null check(city_id ~ '^[A-Z]{2}-[a-z0-9-]+$'),
 excursion_id text not null check(excursion_id ~ '^[a-z0-9-]{1,80}$'),
 task_kind text not null check(task_kind in ('corridor_definition','public_anchor','access_source','route_services')),
 stop_id text not null,
 source_hint text check(source_hint is null or (source_hint ~ '^https://[^[:space:]]+$' and length(source_hint)<=2048)),
 label text not null check(length(label) between 1 and 200),
 origin text not null check(origin in ('published_catalog','builtin_seed')),
 active boolean not null default true,
 status text not null default 'pending' check(status in ('pending','in_review','completed','rejected')),
 priority integer not null default 50 check(priority between 0 and 100),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 primary key(city_id,excursion_id,task_kind,stop_id),
 check((task_kind in ('corridor_definition','route_services') and stop_id='@circuit') or (task_kind='public_anchor' and stop_id='@base') or (task_kind in ('public_anchor','access_source') and stop_id ~ '^[a-z0-9-]{1,80}$'))
);
alter table public.mobility_research_queue enable row level security;
revoke all on public.mobility_research_queue from public,anon,authenticated;
grant select,insert,update on public.mobility_research_queue to service_role;
create index mobility_research_queue_pending_idx on public.mobility_research_queue(priority desc,created_at) where active and status='pending';

-- Only published catalog entries, not review-stage candidates. No outbound traffic.
-- Read catalog facts, never write back into the catalog or update human review state.
create function public.mobility_refresh_research_queue()
returns integer language plpgsql security invoker set search_path='' as $$
declare n integer;
begin
 -- Serialize refreshes. The lock is scoped exclusively to this new queue.
 perform pg_advisory_xact_lock(128389,27118);
 with excursions as (
  select c.id city_id,e->>'id' excursion_id,left(e->>'name',200) label,
   case when e->>'source' ~ '^https://[^[:space:]]+$' and length(e->>'source')<=2048 then e->>'source' end source_hint,
   e->'corridor' corridor
  from public.smart_catalog_cities c
  cross join lateral jsonb_array_elements(case when jsonb_typeof(c.payload->'excursions')='array' then c.payload->'excursions' else '[]'::jsonb end) e
  where c.status='published' and c.id ~ '^[A-Z]{2}-[a-z0-9-]+$'
    and e->>'id' ~ '^[a-z0-9-]{1,80}$' and coalesce(e->>'name','')<>'' and e->>'extension' is distinct from 'true'
 ), stops as (
  select e.city_id,e.excursion_id,s->>'id' stop_id,left(s->>'name',200) label,
   case when s->>'source' ~ '^https://[^[:space:]]+$' and length(s->>'source')<=2048 then s->>'source' end source_hint
  from excursions e cross join lateral jsonb_array_elements(case when jsonb_typeof(e.corridor->'stops')='array' then e.corridor->'stops' else '[]'::jsonb end) s
  where s->>'id' ~ '^[a-z0-9-]{1,80}$' and coalesce(s->>'name','')<>''
 ), task_rows as (
  select city_id,excursion_id,'corridor_definition'::text task_kind,'@circuit'::text stop_id,label,source_hint,70 priority from excursions
  union all select city_id,excursion_id,'route_services','@circuit',label,source_hint,50 from excursions
  union all select city_id,excursion_id,'public_anchor','@base',label,source_hint,75 from excursions where exists(select 1 from stops s where s.city_id=excursions.city_id and s.excursion_id=excursions.excursion_id)
  union all select city_id,excursion_id,k,stop_id,label,source_hint,80 from stops cross join (values('public_anchor'),('access_source')) v(k)
 ), canonical as (
  select distinct on(city_id,excursion_id,task_kind,stop_id) * from task_rows order by city_id,excursion_id,task_kind,stop_id,label,source_hint nulls last
 ), upserted as (
  insert into public.mobility_research_queue(city_id,excursion_id,task_kind,stop_id,label,source_hint,origin,priority)
  select city_id,excursion_id,task_kind,stop_id,label,source_hint,'published_catalog',priority from canonical
  on conflict(city_id,excursion_id,task_kind,stop_id) do update set active=true,label=excluded.label,source_hint=excluded.source_hint,updated_at=now()
  where mobility_research_queue.origin='published_catalog' and (not mobility_research_queue.active or mobility_research_queue.label is distinct from excluded.label or mobility_research_queue.source_hint is distinct from excluded.source_hint)
  returning 1
 )
 select count(*) into n from upserted;
 -- Retire unpublished/removed excursion scopes, retaining review history.
 update public.mobility_research_queue q set active=false,updated_at=now()
 where q.origin='published_catalog' and q.active and not exists(
  select 1 from public.smart_catalog_cities c
  cross join lateral jsonb_array_elements(case when jsonb_typeof(c.payload->'excursions')='array' then c.payload->'excursions' else '[]'::jsonb end) e
  where c.id=q.city_id and c.status='published' and e->>'id'=q.excursion_id and e->>'extension' is distinct from 'true'
  and (q.task_kind in ('corridor_definition','route_services') or exists(
   select 1 from jsonb_array_elements(case when jsonb_typeof(e->'corridor'->'stops')='array' then e->'corridor'->'stops' else '[]'::jsonb end) s
   where s->>'id' ~ '^[a-z0-9-]{1,80}$' and coalesce(s->>'name','')<>'' and (q.stop_id='@base' or s->>'id'=q.stop_id)
  ))
 );
 return n;
end;
$$;
revoke all on function public.mobility_refresh_research_queue() from public,anon,authenticated;
grant execute on function public.mobility_refresh_research_queue() to service_role;

-- Source hints copied from the versioned built-in Reykjanes corridor. They
-- are not proof of coordinates, opening times, volcanic safety or access.
insert into public.mobility_research_queue(city_id,excursion_id,task_kind,stop_id,label,source_hint,origin,priority)
select 'IS-reykjavik','reykjanes',k,stop_id,label,source,'builtin_seed',90
from (values
 ('gardskagi','Garðskagi Lighthouses','https://www.visitreykjanes.is/en/place/the-lighthouse-on-gardskagi'),
 ('bridge-between-continents','Bridge Between Continents','https://www.visitreykjanes.is/en/place/bridge-between-continents'),
 ('gunnuhver','Gunnuhver','https://www.visitreykjanes.is/en/place/gunnuhver'),
 ('reykjanesviti','Reykjanes Lighthouse','https://www.visitreykjanes.is/en/moya/toy/index/place/reykjanes-lighthouse'),
 ('brimketill','Brimketill','https://www.visitreykjanes.is/en/destinations/nature/scenic-nature/brimketill'),
 ('blue-lagoon','Blue Lagoon','https://www.bluelagoon.com/en/opening-hours'),
 ('seltun','Seltún','https://www.visitreykjanes.is/en/place/seltun'),
 ('kleifarvatn','Kleifarvatn','https://www.visitreykjanes.is/en/destinations/nature/scenic-nature/kleifarvatn')
) v(stop_id,label,source) cross join (values('public_anchor'),('access_source')) kinds(k);
insert into public.mobility_research_queue(city_id,excursion_id,task_kind,stop_id,label,origin,priority) values
 ('IS-reykjavik','reykjanes','public_anchor','@base','Public meeting point in Reykjavík','builtin_seed',90);
select public.mobility_refresh_research_queue();
