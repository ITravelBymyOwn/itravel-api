-- Only direct replies to dispatches in the supervised registry. No general mailbox ingestion.
create table public.outreach_astra_supervised_replies (
 provider_id text primary key check(provider_id ~ '^[a-zA-Z0-9_-]{1,128}$'),
 message_id text not null unique check(length(message_id) between 5 and 252),
 dispatch_id uuid not null references public.outreach_astra_supervised_dispatch(id),
 received_at timestamptz not null,
 body text not null check(length(body) between 3 and 1200),
 created_at timestamptz not null default now()
);
create index outreach_astra_supervised_replies_dispatch_idx on public.outreach_astra_supervised_replies(dispatch_id,received_at);
alter table public.outreach_astra_supervised_replies enable row level security;
revoke all on public.outreach_astra_supervised_replies from public,anon,authenticated,service_role;
grant select,insert on public.outreach_astra_supervised_replies to service_role;
