create table public.outreach_astra_evaluations (
  id uuid primary key default gen_random_uuid(),
  prospect_id uuid not null references public.outreach_prospects(id) on delete restrict,
  prospect_version integer not null check (prospect_version > 0),
  actor uuid not null references public.profiles(id) on delete restrict,
  market text not null check (market ~ '^[A-Z]{2}$'),
  locale text not null check (locale in ('es','en','de','fr','pt-BR','it')),
  evidence text not null check (char_length(evidence) between 20 and 2400),
  sources jsonb not null check (jsonb_typeof(sources)='array' and jsonb_array_length(sources) between 1 and 5),
  assessment jsonb not null check (jsonb_typeof(assessment)='object'),
  rule_version text not null check (rule_version='astra-1'),
  coverage integer not null check (coverage between 0 and 100),
  observed_score integer check (observed_score between 0 and 100),
  comparable boolean not null,
  recommendation text not null check (recommendation in ('research','priority_review','review','low_fit_review')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references public.profiles(id) on delete restrict,
  check ((reviewed_at is null)=(reviewed_by is null)),
  check ((coverage=0)=(observed_score is null)),
  check (not comparable or coverage>=70)
);
alter table public.outreach_astra_evaluations enable row level security;
revoke all on table public.outreach_astra_evaluations from public, anon, authenticated, service_role;
grant select, insert, update(reviewed_at,reviewed_by) on table public.outreach_astra_evaluations to service_role;
create index outreach_astra_evaluations_prospect_date_idx on public.outreach_astra_evaluations(prospect_id,created_at desc,id desc);
create index outreach_astra_evaluations_actor_idx on public.outreach_astra_evaluations(actor);
create index outreach_astra_evaluations_reviewed_by_idx on public.outreach_astra_evaluations(reviewed_by);
comment on table public.outreach_astra_evaluations is 'ASTRA versioned evidence assessments; internal admin API only. Does not authorize contact.';

