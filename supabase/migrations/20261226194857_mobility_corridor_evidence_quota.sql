-- Server-only corridor evidence and quota. Default is deny, no external calls.
create table public.mobility_provider_quota (
 provider text primary key check (provider ~ '^[a-z0-9-]{1,60}$'),
 enabled boolean not null default false,
 daily_requests_limit integer not null default 0 check (daily_requests_limit between 0 and 1000000),
 daily_elements_limit integer not null default 0 check (daily_elements_limit between 0 and 1000000000),
 minute_requests_limit integer not null default 0 check (minute_requests_limit between 0 and 10000),
 day_utc date not null default (timezone('UTC', now())::date),
 minute_utc timestamptz not null default date_trunc('minute',now()),
 requests_today integer not null default 0 check (requests_today >= 0),
 elements_today bigint not null default 0 check (elements_today >= 0),
 requests_this_minute integer not null default 0 check (requests_this_minute >= 0),
 last_reserved_at timestamptz
);
alter table public.mobility_provider_quota enable row level security;
revoke all on public.mobility_provider_quota from public, anon, authenticated;
grant select,insert,update on public.mobility_provider_quota to service_role;
insert into public.mobility_provider_quota(provider) values ('openrouteservice');

-- UTC day and minute windows. Row lock serializes concurrent reservations.
-- No refund on failure, because a request may already have reached the provider.
create function public.mobility_reserve_quota(p_provider text,p_requests integer,p_elements integer)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare q public.mobility_provider_quota%rowtype;
        ts timestamptz;
        d date;
        m timestamptz;
        rd integer;
        ed bigint;
        rm integer;
begin
 if p_provider is null or p_requests is distinct from 1 or p_elements is null or p_elements not between 1 and 961 then return false; end if;
 select * into q from public.mobility_provider_quota where provider=p_provider for update;
 if not found or not q.enabled then return false; end if;
 ts := clock_timestamp();
 d := timezone('UTC',ts)::date;
 m := date_trunc('minute',ts);
 rd := case when q.day_utc=d then q.requests_today else 0 end;
 ed := case when q.day_utc=d then q.elements_today else 0 end;
 rm := case when q.minute_utc=m then q.requests_this_minute else 0 end;
 if rd::bigint+p_requests>q.daily_requests_limit or ed+p_elements>q.daily_elements_limit or rm::bigint+p_requests>q.minute_requests_limit then return false; end if;
 update public.mobility_provider_quota set day_utc=d,minute_utc=m,requests_today=rd+p_requests,elements_today=ed+p_elements,requests_this_minute=rm+p_requests,last_reserved_at=ts where provider=p_provider;
 return true;
end;
$$;
revoke all on function public.mobility_reserve_quota(text,integer,integer) from public, anon, authenticated;
grant execute on function public.mobility_reserve_quota(text,integer,integer) to service_role;

-- Only public meeting points and public attraction entrances; no traveler coordinates.
create table public.mobility_public_anchor (
 city_id text not null check (city_id ~ '^[A-Z]{2}-[a-z0-9-]+$'),
 excursion_id text not null check (excursion_id ~ '^[a-z0-9-]{1,80}$'),
 stop_id text not null,
 anchor_id text not null check (anchor_id ~ '^[A-Za-z0-9:_-]{1,120}$'),
 kind text not null,
 longitude double precision not null check(longitude between -180 and 180),
 latitude double precision not null check(latitude between -90 and 90),
 source text not null check(source ~ '^https://[^[:space:]]+$' and length(source)<=2048),
 status text not null default 'pending' check(status in ('pending','verified_public','rejected')),
 observed_at timestamptz not null,
 valid_until timestamptz not null check(valid_until>observed_at),
 primary key(city_id,excursion_id,stop_id,anchor_id),
 check ((stop_id='@base' and kind='public_meeting_point') or (stop_id ~ '^[a-z0-9-]{1,80}$' and anchor_id=stop_id and kind='public_attraction_access'))
);
alter table public.mobility_public_anchor enable row level security;
revoke all on public.mobility_public_anchor from public, anon, authenticated;
grant select,insert,update on public.mobility_public_anchor to service_role;

-- Explicit date-qualified access. Empty array may represent a documented closure.
-- This is not a real-time statement of road safety or booking inventory.
create function public.mobility_valid_access_windows(w jsonb)
returns boolean language plpgsql immutable security invoker set search_path='' as $$
declare x jsonb; s numeric; e numeric;
begin
 if w is null or jsonb_typeof(w)<>'array' then return false; end if;
 if jsonb_array_length(w)>24 then return false; end if;
 for x in select value from jsonb_array_elements(w) loop
  if jsonb_typeof(x) is distinct from 'object' or jsonb_typeof(x->'start') is distinct from 'number' or jsonb_typeof(x->'end') is distinct from 'number' then return false; end if;
  s := (x->>'start')::numeric; e := (x->>'end')::numeric;
  if s<>trunc(s) or e<>trunc(e) or s<0 or e>1440 or e<=s then return false; end if;
 end loop;
 return true;
end;
$$;
revoke all on function public.mobility_valid_access_windows(jsonb) from public, anon, authenticated;
grant execute on function public.mobility_valid_access_windows(jsonb) to service_role;
create table public.mobility_date_access (
 city_id text not null check(city_id ~ '^[A-Z]{2}-[a-z0-9-]+$'),
 excursion_id text not null check(excursion_id ~ '^[a-z0-9-]{1,80}$'),
 stop_id text not null check(stop_id ~ '^[a-z0-9-]{1,80}$'),
 access_date date not null,
 source text not null check(source ~ '^https://[^[:space:]]+$' and length(source)<=2048),
 status text not null default 'pending' check(status in ('pending','source_supported','rejected')),
 windows jsonb not null check(public.mobility_valid_access_windows(windows)),
 observed_at timestamptz not null,
 valid_until timestamptz not null check(valid_until>observed_at),
 primary key(city_id,excursion_id,stop_id,access_date)
);
alter table public.mobility_date_access enable row level security;
revoke all on public.mobility_date_access from public, anon, authenticated;
grant select,insert,update on public.mobility_date_access to service_role;
