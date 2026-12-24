-- QA only. No published content or existing card/photo changes.
create table public.smart_catalog_structured_profile_qa (
  source_qid text primary key references public.smart_catalog_canonical_staging_qa(source_qid) on delete cascade,
  state text not null check(state in ('running','candidate','needs_review','retry')),
  registry text[] not null check(cardinality(registry) between 1 and 20),
  attempt_day date not null,
  attempt_count integer not null default 1 check(attempt_count between 1 and 3),
  lease_id uuid,
  lease_until timestamptz,
  checked_at timestamptz,
  valid_until timestamptz,
  next_retry_at timestamptz,
  source_revision bigint,
  facts jsonb not null default '{}'::jsonb check(jsonb_typeof(facts)='object'),
  candidates jsonb not null default '{}'::jsonb check(jsonb_typeof(candidates)='object'),
  last_reason text,
  publication_authorized boolean not null default false check(not publication_authorized),
  check ((state='running')=(lease_id is not null and lease_until is not null))
);
alter table public.smart_catalog_structured_profile_qa enable row level security;
revoke all on public.smart_catalog_structured_profile_qa from public, anon, authenticated;
grant select,insert,update,delete on public.smart_catalog_structured_profile_qa to service_role;

create function public.smart_catalog_claim_structured_profile_qa()
returns table(source_qid text, identity jsonb, languages text[], lease_id uuid)
language plpgsql security invoker set search_path='' as $$
declare
  v_qid text; v_registry text[]; v_lease uuid:=gen_random_uuid();
  v_now timestamptz:=clock_timestamp(); v_day date:=(v_now at time zone 'UTC')::date;
begin
  -- Serialize claims across at most three active cards; one network attempt UTC/day.
  perform pg_advisory_xact_lock(19702124);
  select catalog_languages into v_registry from public.smart_catalog_worker_control where id;
  if v_registry is null or cardinality(v_registry) not between 1 and 20 then return; end if;
  if exists(select 1 from public.smart_catalog_structured_profile_qa p where p.attempt_day=v_day) then return; end if;
  select s.source_qid into v_qid
  from public.smart_catalog_canonical_staging_qa s
  left join public.smart_catalog_structured_profile_qa p on p.source_qid=s.source_qid
  where not s.publication_authorized
    and s.shared_fields->'identity'->>'qid'=s.source_qid
    and s.shared_fields->'identity'->>'cityQid' ~ '^Q[1-9][0-9]*$'
    and s.shared_fields->'identity'->>'countryQid' ~ '^Q[1-9][0-9]*$'
    and (p.source_qid is null or (
      (p.state<>'running' or p.lease_until<=v_now)
      and (p.next_retry_at is null or p.next_retry_at<=v_now or p.registry is distinct from v_registry)
      and (p.valid_until is null or p.valid_until<=v_now or p.registry is distinct from v_registry)
    ))
  order by s.active_slot limit 1;
  if v_qid is null then return; end if;
  insert into public.smart_catalog_structured_profile_qa as p(source_qid,state,registry,attempt_day,lease_id,lease_until)
  values(v_qid,'running',v_registry,v_day,v_lease,v_now+interval '5 minutes')
  on conflict on constraint smart_catalog_structured_profile_qa_pkey do update
  set state='running',registry=v_registry,attempt_day=v_day,
    attempt_count=case when p.registry is distinct from v_registry or p.attempt_count>=3 or p.state='candidate' then 1 else p.attempt_count+1 end,
    lease_id=v_lease,lease_until=v_now+interval '5 minutes';
  return query select s.source_qid,s.shared_fields->'identity',v_registry,v_lease
  from public.smart_catalog_canonical_staging_qa s where s.source_qid=v_qid;
end $$;

create function public.smart_catalog_finish_structured_profile_qa(p_qid text,p_lease uuid,p_state text,p_revision bigint,p_facts jsonb,p_candidates jsonb,p_reason text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare r public.smart_catalog_structured_profile_qa%rowtype; v_now timestamptz:=clock_timestamp(); v_registry text[];
begin
  if p_state not in ('candidate','needs_review','retry') then return false; end if;
  select * into r from public.smart_catalog_structured_profile_qa where source_qid=p_qid and lease_id=p_lease and state='running' for update;
  if not found or r.lease_until<=v_now then return false; end if;
  select catalog_languages into v_registry from public.smart_catalog_worker_control where id;
  if r.registry is distinct from v_registry then
    update public.smart_catalog_structured_profile_qa set state='retry',lease_id=null,lease_until=null,
      next_retry_at=v_now, last_reason='registry_changed' where source_qid=p_qid; return false;
  end if;
  if p_state='candidate' then
    if p_revision is null or p_revision<=0 or JSONB_TYPEOF(p_facts)<>'object' or JSONB_TYPEOF(p_candidates)<>'object'
      or not (p_facts ?& array['type','style','inception','city','country'])
      or (select count(*) from jsonb_object_keys(p_candidates))<>cardinality(r.registry)
      or exists(select 1 from unnest(r.registry) l where not(p_candidates ? l))
      or exists(select 1 from jsonb_each(p_candidates) c where jsonb_typeof(c.value)<>'object'
        or c.value->'validated' is distinct from 'false'::jsonb
        or coalesce(c.value->>'state','') not in ('structured_template_candidate','pending'))
      or not exists(select 1 from jsonb_each(p_candidates) c where c.value->>'state'='structured_template_candidate')
    then return false; end if;
  end if;
  update public.smart_catalog_structured_profile_qa
  set state=p_state,lease_id=null,lease_until=null,checked_at=v_now,
      valid_until=case when p_state='candidate' then v_now+interval '7 days' else null end,
      next_retry_at=case when p_state='candidate' then null when p_state='retry' and r.attempt_count<3 then v_now+interval '1 day' else v_now+interval '7 days' end,
      source_revision=case when p_state='candidate' then p_revision else source_revision end,
      facts=case when p_state='candidate' then p_facts else facts end,
      candidates=case when p_state='candidate' then p_candidates else candidates end,
      last_reason=left(p_reason,120)
  where source_qid=p_qid;
  return true;
end $$;
revoke all on function public.smart_catalog_claim_structured_profile_qa() from public,anon,authenticated;
revoke all on function public.smart_catalog_finish_structured_profile_qa(text,uuid,text,bigint,jsonb,jsonb,text) from public,anon,authenticated;
grant execute on function public.smart_catalog_claim_structured_profile_qa() to service_role;
grant execute on function public.smart_catalog_finish_structured_profile_qa(text,uuid,text,bigint,jsonb,jsonb,text) to service_role;

create view public.smart_catalog_structured_profile_audit_qa with (security_invoker=true) as
select s.source_qid,s.active_slot,p.source_revision,p.checked_at,p.valid_until,p.state as profile_state,
  l.lang,
  case when p.source_qid is null then 'missing'
       when p.registry is distinct from c.catalog_languages then 'registry_refresh'
       when p.state<>'candidate' or p.valid_until<=now() then 'stale_or_pending'
       when p.candidates->l.lang->>'state'='structured_template_candidate' then 'structured_template_unvalidated'
       else coalesce(p.candidates->l.lang->>'reason','missing') end as language_state,
  false as publication_authorized
from public.smart_catalog_canonical_staging_qa s
cross join public.smart_catalog_worker_control c
cross join lateral unnest(c.catalog_languages) l(lang)
left join public.smart_catalog_structured_profile_qa p on p.source_qid=s.source_qid
where c.id;
revoke all on public.smart_catalog_structured_profile_audit_qa from public,anon,authenticated;
grant select on public.smart_catalog_structured_profile_audit_qa to service_role;
