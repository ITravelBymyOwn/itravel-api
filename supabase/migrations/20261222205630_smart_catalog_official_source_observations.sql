-- QA source-evidence pilot; no public read, no publication, no raw HTML stored.
create table public.smart_catalog_official_source_observations (
 city_id text not null references public.smart_catalog_cities(id),
 card_id text not null,
 adapter text not null,
 observed_day date not null,
 source_qid text not null check (source_qid ~ '^Q[1-9][0-9]*$'),
 source_url text not null check (source_url ~ '^https://'),
 state text not null check (state in ('running','source_evidence','needs_review','retry')),
 evidence jsonb not null default '{}' check (octet_length(evidence::text)<=12000),
 checked_at timestamptz not null default now(),
 valid_until timestamptz,
 primary key(city_id,card_id,adapter,observed_day)
);
alter table public.smart_catalog_official_source_observations enable row level security;
revoke all on public.smart_catalog_official_source_observations from public,anon,authenticated;
grant select,insert,update on public.smart_catalog_official_source_observations to service_role;
comment on table public.smart_catalog_official_source_observations is 'Internal factual source observations; never public approval. A new observation preserves prior evidence.';
