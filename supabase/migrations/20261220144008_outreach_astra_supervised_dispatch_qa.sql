-- Isolated QA registry; no provider calls. An unresolved claim permanently blocks resending.
create table public.outreach_astra_supervised_dispatch (
 id uuid primary key default gen_random_uuid(),
 plan_id uuid not null,candidate_index int not null,locale text not null,version int not null,
 recipient text not null unique,
 actor uuid not null references public.profiles(id),
 created_at timestamptz not null default now(),
 unique(plan_id,candidate_index,locale,version),
 foreign key(plan_id,candidate_index,locale,version) references public.outreach_astra_contact_permissions(plan_id,candidate_index,locale,version)
);
create table public.outreach_astra_dispatch_results (
 dispatch_id uuid primary key references public.outreach_astra_supervised_dispatch(id),
 state text not null check(state in ('accepted','uncertain')),
 provider_id text unique,
 created_at timestamptz not null default now(),
 check((state='accepted' and provider_id ~ '^[a-zA-Z0-9_-]{1,128}$' and provider_id is not null) or (state='uncertain' and provider_id is null))
);
alter table public.outreach_astra_supervised_dispatch enable row level security;
alter table public.outreach_astra_dispatch_results enable row level security;
revoke all on public.outreach_astra_supervised_dispatch,public.outreach_astra_dispatch_results from public,anon,authenticated,service_role;
grant select,insert on public.outreach_astra_supervised_dispatch,public.outreach_astra_dispatch_results to service_role;
create function public.itbmo_astra_supervised_dispatch(p_actor uuid,p_action text,p_plan uuid,p_index int,p_locale text,p_version int,p_market text,p_confirm boolean)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare r jsonb; e text; rec public.outreach_astra_supervised_dispatch%rowtype; revision public.outreach_astra_message_revisions%rowtype; result_state text;
begin
 if public.itbmo_accounting_admin(p_actor) is distinct from true then return jsonb_build_object('status','forbidden');end if;
 if p_action is null or p_action not in ('status','claim') or (p_action='claim' and p_confirm is distinct from true) then return jsonb_build_object('status','invalid');end if;
 r:=public.itbmo_astra_dispatch_rehearsal(p_actor,'status',p_plan,p_index,p_locale,p_version,p_market);
 if r->>'status' is distinct from 'ok' then return r;end if;
 if r->>'state' is distinct from 'simulated' then return jsonb_build_object('status','ok','state',r->>'state');end if;
 -- rehearsal holds the campaign and normalized-recipient lock until transaction end.
 select recipient into e from public.outreach_astra_contact_permissions where plan_id=p_plan and candidate_index=p_index and locale=p_locale and version=p_version;
 select * into rec from public.outreach_astra_supervised_dispatch where recipient=e;
 if found then
  if rec.plan_id is distinct from p_plan or rec.candidate_index is distinct from p_index or rec.locale is distinct from p_locale or rec.version is distinct from p_version then
   return jsonb_build_object('status','ok','state','prior_dispatch');end if;
  select state into result_state from public.outreach_astra_dispatch_results where dispatch_id=rec.id;
  return jsonb_build_object('status','ok','state',coalesce(result_state,'uncertain'));
 end if;
 if p_action='status' then return jsonb_build_object('status','ok','state','ready');end if;
 select * into revision from public.outreach_astra_message_revisions where plan_id=p_plan and candidate_index=p_index and locale=p_locale and version=p_version;
 if revision.review_state is distinct from 'approved' then return jsonb_build_object('status','not_approved');end if;
 insert into public.outreach_astra_supervised_dispatch(plan_id,candidate_index,locale,version,recipient,actor)
 values(p_plan,p_index,p_locale,p_version,e,p_actor) on conflict do nothing returning * into rec;
 if rec.id is null then return jsonb_build_object('status','ok','state','uncertain');end if;
 -- This return is service-role only; never return it to the browser.
 return jsonb_build_object('status','ok','state','claimed','id',rec.id,'recipient',e,'subject',revision.subject,'body',revision.body,'created_at',rec.created_at);
end $$;
revoke all on function public.itbmo_astra_supervised_dispatch(uuid,text,uuid,int,text,int,text,boolean) from public,anon,authenticated,service_role;
grant execute on function public.itbmo_astra_supervised_dispatch(uuid,text,uuid,int,text,int,text,boolean) to service_role;
