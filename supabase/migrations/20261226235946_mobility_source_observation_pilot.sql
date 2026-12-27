create table public.mobility_source_observation (
 city_id text not null,
 excursion_id text not null,
 stop_id text not null,
 adapter text not null check(adapter='official_structured_v1'),
 observed_day date not null,
 source_url text not null check(source_url ~ '^https://[^[:space:]]+$' and length(source_url)<=2048),
 state text not null check(state in ('running','candidate','needs_review','retry')),
 evidence jsonb not null default '{}'::jsonb check(jsonb_typeof(evidence)='object' and octet_length(evidence::text)<=20000),
 checked_at timestamptz not null default now(),
 valid_until timestamptz,
 primary key(city_id,excursion_id,stop_id,adapter,observed_day),
 check(valid_until is null or valid_until>checked_at)
);
alter table public.mobility_source_observation enable row level security;
revoke all on public.mobility_source_observation from public,anon,authenticated;
grant select,insert,update on public.mobility_source_observation to service_role;
create index mobility_source_observation_lookup on public.mobility_source_observation(city_id,excursion_id,stop_id,adapter,observed_day desc);
