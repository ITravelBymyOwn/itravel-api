-- QA pilot: factual metadata only. A source observation is NOT an approved photo.
create table public.smart_catalog_draft_photo_observations (
 source_qid text not null check (source_qid ~ '^Q[1-9][0-9]*$'),
 media_id text not null check (media_id ~ '^M[1-9][0-9]*$'),
 observed_day date not null,
 city_id text not null references public.smart_catalog_cities(id),
 card_id text not null,
 evidence jsonb not null check (jsonb_typeof(evidence)='object' and evidence->>'photoApproved'='false' and evidence->>'publicationAuthorized'='false' and evidence->>'qid'=source_qid and evidence->>'mediaId'=media_id),
 checked_at timestamptz not null default now(),
 primary key(source_qid,media_id,observed_day),
 check(card_id=lower(source_qid))
);
alter table public.smart_catalog_draft_photo_observations enable row level security;
revoke all on public.smart_catalog_draft_photo_observations from public,anon,authenticated;
grant select,insert on public.smart_catalog_draft_photo_observations to service_role;
