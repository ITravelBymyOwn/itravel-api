-- QA only: records a simulated dispatch, never a provider request or commercial activity.
create table public.outreach_astra_dispatch_rehearsals (
 plan_id uuid not null,candidate_index integer not null,locale text not null,version integer not null,
 actor uuid not null references public.profiles(id) on delete restrict,
 created_at timestamptz not null default now(),
 primary key(plan_id,candidate_index,locale,version),
 foreign key(plan_id,candidate_index,locale,version) references public.outreach_astra_contact_permissions(plan_id,candidate_index,locale,version) on delete restrict
);
alter table public.outreach_astra_dispatch_rehearsals enable row level security;
revoke all on public.outreach_astra_dispatch_rehearsals from public,anon,authenticated,service_role;
grant select,insert on public.outreach_astra_dispatch_rehearsals to service_role;
create function public.itbmo_astra_dispatch_rehearsal(p_actor uuid,p_action text,p_plan uuid,p_index integer,p_locale text,p_version integer,p_market text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare r jsonb; e text; p public.outreach_astra_campaign_plans%rowtype; recorded timestamptz;
begin
 if public.itbmo_accounting_admin(p_actor) is distinct from true then return jsonb_build_object('status','forbidden');end if;
 if p_action is null or p_action not in ('status','rehearse') then return jsonb_build_object('status','invalid');end if;
 -- Reuses the existing current-campaign lock, version and approval validation.
 r:=public.itbmo_astra_contact_permission(p_actor,'read',null,null,p_plan,p_index,p_locale,p_version,null);
 if r->>'status'<>'ok' then return r;end if;
 select * into p from public.outreach_astra_campaign_plans where id=p_plan;
 if p.market is distinct from p_market or p.market='UA' then return jsonb_build_object('status','market_blocked');end if;
 e:=r->'permission'->>'recipient';
 if e is null then return jsonb_build_object('status','ok','state','permission_required','external_send_enabled',false);end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(e,20261219));
 if exists(select 1 from public.outreach_astra_no_contact where recipient=e) then
 return jsonb_build_object('status','ok','state','recipient_blocked','external_send_enabled',false);end if;
 if exists(select 1 from public.outreach_dispatch where lower(trim(recipient))=e) then
 return jsonb_build_object('status','ok','state','prior_dispatch','external_send_enabled',false);end if;
 select created_at into recorded from public.outreach_astra_dispatch_rehearsals where plan_id=p_plan and candidate_index=p_index and locale=p_locale and version=p_version;
 if recorded is null and p_action='rehearse' then
 insert into public.outreach_astra_dispatch_rehearsals(plan_id,candidate_index,locale,version,actor) values(p_plan,p_index,p_locale,p_version,p_actor)
 on conflict do nothing;
 select created_at into recorded from public.outreach_astra_dispatch_rehearsals where plan_id=p_plan and candidate_index=p_index and locale=p_locale and version=p_version;
 end if;
 return jsonb_build_object('status','ok','state',case when recorded is null then 'ready' else 'simulated' end,'created_at',recorded,'external_send_enabled',false);
end; $$;
revoke all on function public.itbmo_astra_dispatch_rehearsal(uuid,text,uuid,integer,text,integer,text) from public,anon,authenticated,service_role;
grant execute on function public.itbmo_astra_dispatch_rehearsal(uuid,text,uuid,integer,text,integer,text) to service_role;
