-- QA-only additive search snapshots. No external communication or prospect creation.
create table public.outreach_astra_discovery_runs (
  id uuid primary key default gen_random_uuid(),
  actor uuid not null references public.profiles(id) on delete restrict,
  campaign_id uuid references public.outreach_campaigns(id) on delete restrict,
  query text not null check(char_length(query) between 2 and 80),
  market text not null check(market ~ '^[A-Z]{2}$'),
  locale text not null check(locale in ('es','en','de','fr','pt-BR','it')),
  channel text not null check(channel in ('all','blog','youtube','instagram','tiktok')),
  status text not null check(status in ('ok','no_sources')),
  rows jsonb not null check(jsonb_typeof(rows)='array' and octet_length(rows::text)<=15000 and
    ((status='ok' and jsonb_array_length(rows) between 1 and 5) or (status='no_sources' and jsonb_array_length(rows)=0))),
  created_at timestamptz not null default now()
);
alter table public.outreach_astra_discovery_runs enable row level security;
revoke all on public.outreach_astra_discovery_runs from public,anon,authenticated,service_role;
grant select,insert on public.outreach_astra_discovery_runs to service_role;
create index outreach_astra_discovery_runs_recent_idx on public.outreach_astra_discovery_runs(created_at desc,id desc);
create index outreach_astra_discovery_runs_campaign_idx on public.outreach_astra_discovery_runs(campaign_id);
create index outreach_astra_discovery_runs_actor_idx on public.outreach_astra_discovery_runs(actor);
