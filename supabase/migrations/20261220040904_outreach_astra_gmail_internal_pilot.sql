-- Preview only: one controlled internal email, never a prospect dispatch.
create table public.outreach_astra_gmail_pilot (
  pilot_id text primary key check (pilot_id='internal-v1'),
  actor uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  state text not null default 'reserved' check (state in ('reserved','accepted','uncertain')),
  provider_message_id text check(provider_message_id is null or provider_message_id ~ '^[a-zA-Z0-9_-]{1,128}$'),
  finished_at timestamptz,
  check ((state='reserved' and finished_at is null and provider_message_id is null)
      or (state='accepted' and finished_at is not null and provider_message_id is not null)
      or (state='uncertain' and finished_at is not null and provider_message_id is null))
);
alter table public.outreach_astra_gmail_pilot enable row level security;
revoke all on public.outreach_astra_gmail_pilot from public,anon,authenticated,service_role;
grant select,insert on public.outreach_astra_gmail_pilot to service_role;
grant update(state,provider_message_id,finished_at) on public.outreach_astra_gmail_pilot to service_role;

create function public.itbmo_astra_gmail_pilot_claim(p_actor uuid)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if public.itbmo_accounting_admin(p_actor) is distinct from true then return false; end if;
 insert into public.outreach_astra_gmail_pilot(pilot_id,actor) values('internal-v1',p_actor)
 on conflict(pilot_id) do nothing;
 return found;
end $$;
revoke all on function public.itbmo_astra_gmail_pilot_claim(uuid) from public,anon,authenticated,service_role;
grant execute on function public.itbmo_astra_gmail_pilot_claim(uuid) to service_role;
