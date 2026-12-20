-- QA catalog foundation; no traveler identifiers, no production writes.
create table if not exists public.smart_catalog_cities (
  id text primary key check (id ~ '^[A-Z]{2}-[a-z0-9-]{1,120}$'),
  country_code text not null check (country_code ~ '^[A-Z]{2}$'),
  city_name text not null check (length(city_name) between 1 and 120),
  status text not null default 'queued' check(status in ('queued','researching','review','published','failed')),
  payload jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check(status <> 'published' or (payload is not null and jsonb_typeof(payload)='object'))
);
create table if not exists public.smart_catalog_photo_queue (
  city_id text not null references public.smart_catalog_cities(id),
  item_id text not null,
  subject text not null,
  source_url text not null,
  status text not null default 'pending' check(status in ('pending','license_review','quality_review','ready','unavailable')),
  attempts integer not null default 0 check(attempts>=0),
  updated_at timestamptz not null default now(),
  primary key(city_id,item_id)
);
alter table public.smart_catalog_cities enable row level security;
alter table public.smart_catalog_photo_queue enable row level security;
revoke all on public.smart_catalog_cities,public.smart_catalog_photo_queue from public,anon,authenticated;
grant select,insert,update on public.smart_catalog_cities,public.smart_catalog_photo_queue to service_role;
create or replace function public.smart_catalog_enqueue(p_id text,p_country text,p_city text)
returns text language plpgsql security invoker set search_path='' as $$
declare result text;
begin
  perform pg_catalog.pg_advisory_xact_lock(51408193);
  select status into result from public.smart_catalog_cities where id=p_id;
  if found then return result; end if;
  if (select count(*) from public.smart_catalog_cities where created_at>=date_trunc('day',now()) and status<>'published')>=30 then return 'daily_limit'; end if;
  insert into public.smart_catalog_cities(id,country_code,city_name) values(p_id,p_country,p_city);
  return 'queued';
end;$$;
revoke all on function public.smart_catalog_enqueue(text,text,text) from public,anon,authenticated;
grant execute on function public.smart_catalog_enqueue(text,text,text) to service_role;
