-- Preview/QA only. An internal contact record is never a send authorization.
create table public.outreach_astra_no_contact (
 recipient text primary key check(length(recipient)<=254 and recipient=lower(trim(recipient))),
 reason text not null check(reason in ('opt_out','invalid_address','admin_block')),
 actor uuid not null references public.profiles(id) on delete restrict,
 created_at timestamptz not null default now()
);
create table public.outreach_astra_contact_permissions (
 plan_id uuid not null,candidate_index integer not null,locale text not null,version integer not null,
 recipient text not null check(length(recipient)<=254 and recipient=lower(trim(recipient))),
 evidence_kind text not null check(evidence_kind in ('explicit_request','documented_permission')),
 evidence text not null check(length(trim(evidence)) between 10 and 300),
 actor uuid not null references public.profiles(id) on delete restrict,
 created_at timestamptz not null default now(),
 primary key(plan_id,candidate_index,locale,version),
 foreign key(plan_id,candidate_index,locale,version) references public.outreach_astra_message_revisions(plan_id,candidate_index,locale,version) on delete restrict
);
alter table public.outreach_astra_no_contact enable row level security;
alter table public.outreach_astra_contact_permissions enable row level security;
revoke all on public.outreach_astra_no_contact,public.outreach_astra_contact_permissions from public,anon,authenticated,service_role;
grant select,insert on public.outreach_astra_no_contact,public.outreach_astra_contact_permissions to service_role;
create index outreach_astra_permission_recipient_idx on public.outreach_astra_contact_permissions(recipient);
create function public.itbmo_astra_contact_permission(p_actor uuid,p_action text,p_email text,p_reason text,p_plan uuid,p_index integer,p_locale text,p_version integer,p_evidence text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare e text:=lower(trim(p_email)); p public.outreach_astra_campaign_plans%rowtype; c public.outreach_campaigns%rowtype; d public.outreach_astra_message_revisions%rowtype; a public.outreach_astra_contact_permissions%rowtype; b public.outreach_astra_no_contact%rowtype;
begin
 if public.itbmo_accounting_admin(p_actor) is distinct from true then return jsonb_build_object('status','forbidden'); end if;
 if p_action is null or p_action not in ('lookup','block','read','record') then return jsonb_build_object('status','invalid'); end if;
 if p_action in ('lookup','block','record') and (e is null or length(e)>254 or e !~ '^[a-z0-9.!#$%&''*+/=?^_`{|}~-]+@[a-z0-9]([a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}$' or e like '%..%' or e in ('itravelbymyown@gmail.com','affiliates@itravelbymyown.com')) then return jsonb_build_object('status','invalid'); end if;
 if p_action in ('lookup','block') then
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(e,20261219));
  if p_action='block' then
   if p_reason is null or p_reason not in ('opt_out','invalid_address','admin_block') then return jsonb_build_object('status','invalid');end if;
   insert into public.outreach_astra_no_contact(recipient,reason,actor) values(e,p_reason,p_actor) on conflict(recipient) do nothing;
  end if;
  select * into b from public.outreach_astra_no_contact where recipient=e;
  return jsonb_build_object('status','ok','blocked',found,'reason',b.reason,'created_at',b.created_at);
 end if;
 if p_plan is null or p_index is null or p_index not between 0 and 19 or p_locale is null or p_locale not in ('es','en','de','fr','pt-BR','it') or p_version is null or p_version not between 1 and 1000 then return jsonb_build_object('status','invalid'); end if;
 select * into p from public.outreach_astra_campaign_plans where id=p_plan;
 if not found then return jsonb_build_object('status','missing');end if;
 select * into c from public.outreach_campaigns where id=p.campaign_id for update;
 if not found or c.state not in ('draft','active') or p.brief_revision is distinct from c.astra_brief_revision or p.market is distinct from c.astra_market or p.locale is distinct from c.astra_locale
 or p.id is distinct from (select id from public.outreach_astra_campaign_plans where campaign_id=c.id and brief_revision=c.astra_brief_revision order by created_at desc,id desc limit 1)
 then return jsonb_build_object('status','campaign_conflict');end if;
 select * into d from public.outreach_astra_message_revisions where plan_id=p_plan and candidate_index=p_index and locale=p_locale order by version desc limit 1;
 if not found or d.version<>p_version or d.review_state<>'approved' then return jsonb_build_object('status','not_approved');end if;
 select * into a from public.outreach_astra_contact_permissions where plan_id=p_plan and candidate_index=p_index and locale=p_locale and version=p_version;
 if p_action='record' then
  if p_reason is null or p_reason not in ('explicit_request','documented_permission') or p_evidence is null or length(trim(p_evidence)) not between 10 and 300 then return jsonb_build_object('status','invalid'); end if;
  if a.recipient is not null then return jsonb_build_object('status','already_recorded');end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(e,20261219));
  if exists(select 1 from public.outreach_astra_no_contact where recipient=e) then return jsonb_build_object('status','recipient_blocked');end if;
  insert into public.outreach_astra_contact_permissions(plan_id,candidate_index,locale,version,recipient,evidence_kind,evidence,actor) values(p_plan,p_index,p_locale,p_version,e,p_reason,trim(p_evidence),p_actor) returning * into a;
 end if;
 if a.recipient is null then return jsonb_build_object('status','ok','permission',null);end if;
 select * into b from public.outreach_astra_no_contact where recipient=a.recipient;
 return jsonb_build_object('status','ok','permission',jsonb_build_object('recipient',a.recipient,'kind',a.evidence_kind,'evidence',a.evidence,'created_at',a.created_at,'blocked',found,'block_reason',b.reason));
end; $$;
revoke all on function public.itbmo_astra_contact_permission(uuid,text,text,text,uuid,integer,text,integer,text) from public,anon,authenticated,service_role;
grant execute on function public.itbmo_astra_contact_permission(uuid,text,text,text,uuid,integer,text,integer,text) to service_role;
