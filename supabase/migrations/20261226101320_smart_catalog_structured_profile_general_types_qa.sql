-- QA only. Candidate validation, not publication approval. No writes in helper.
create function public.smart_catalog_validate_structured_candidate_qa(p_qid text,p_revision bigint,p_registry text[],p_facts jsonb,p_candidates jsonb,p_identity jsonb)
returns boolean language plpgsql immutable security invoker set search_path='' as $fn$
declare
  v_type text; v_arch boolean; v_inception boolean; v_source text;
  v_keys jsonb; v_props jsonb:='{"type":"P31","style":"P149","inception":"P571","city":"P131","country":"P17"}'::jsonb;
  f record; c record;
begin
 if p_qid is null or p_qid !~ '^Q[1-9][0-9]*$' or p_revision is null or p_revision<=0
 or p_registry is null or cardinality(p_registry) not between 1 and 20 or exists(select 1 from unnest(p_registry) l where l is null or l !~ '^[a-z]{2,3}(-[a-z0-9]{2,8})?$')
 or (select count(distinct l) from unnest(p_registry) l)<>cardinality(p_registry)
 or jsonb_typeof(p_facts) is distinct from 'object' or jsonb_typeof(p_candidates) is distinct from 'object'
 or jsonb_typeof(p_identity) is distinct from 'object'
 or p_identity->>'qid' is distinct from p_qid or p_identity->>'locationStatus' is distinct from 'source_supported'
 or coalesce(p_identity->>'cityQid','') !~ '^Q[1-9][0-9]*$' or coalesce(p_identity->>'countryQid','') !~ '^Q[1-9][0-9]*$'
 or not(p_facts ?& array['type','city','country']) then return false; end if;
 v_type:=p_facts->'type'->>'value';
 if v_type is null or v_type not in ('Q16970','Q2977','Q23413','Q16560','Q33506','Q207694','Q22698','Q167346','Q43501','Q839954','Q40080','Q34038') then return false; end if;
 v_arch:=v_type in ('Q16970','Q2977','Q23413','Q16560');
 v_inception:=p_facts ? 'inception';
 if p_facts->'city'->>'value' is distinct from p_identity->>'cityQid' or p_facts->'country'->>'value' is distinct from p_identity->>'countryQid' then return false; end if;
 if v_arch then
   if not(p_facts ?& array['style','inception']) or coalesce(p_facts->'style'->>'value','') not in ('Q176483','Q840829','Q46261','Q236122','Q54111') then return false; end if;
   v_keys:='["type","style","inception","city"]'::jsonb;
 else
   if p_facts ? 'style' or (v_inception and v_type not in ('Q33506','Q207694','Q167346','Q43501')) then return false; end if;
   v_keys:=case when v_inception then '["type","city","inception"]'::jsonb else '["type","city"]'::jsonb end;
 end if;
 if v_inception then
   if jsonb_typeof(p_facts->'inception'->'value') is distinct from 'number' or coalesce(p_facts->'inception'->>'value','') !~ '^[0-9]{1,4}$' then return false; end if;
   if (p_facts->'inception'->>'value')::int not between 1 and 2100 then return false; end if;
 end if;
 v_source:='https://www.wikidata.org/wiki/'||p_qid||'?oldid='||p_revision;
 for f in select * from jsonb_each(p_facts) loop
   if not(v_props ? f.key) or jsonb_typeof(f.value) is distinct from 'object'
   or f.value->>'property' is distinct from v_props->>f.key or f.value->>'source' is distinct from v_source
   or f.value->>'license' is distinct from 'CC0-1.0' or coalesce(f.value->>'statement','') !~* ('^'||p_qid||'\$[^[:space:]]+$')
   or jsonb_typeof(f.value->'reference_count') is distinct from 'number' or coalesce(f.value->>'reference_count','') !~ '^[0-9]+$'
   or (f.key<>'inception' and jsonb_typeof(f.value->'value') is distinct from 'string') then return false; end if;
 end loop;
 if (select count(*) from jsonb_object_keys(p_candidates))<>cardinality(p_registry) or exists(select 1 from unnest(p_registry) l where not(p_candidates ? l))
 or not exists(select 1 from jsonb_each(p_candidates) x where x.value->>'state'='structured_template_candidate') then return false; end if;
 for c in select * from jsonb_each(p_candidates) loop
   if jsonb_typeof(c.value) is distinct from 'object' or c.value->'validated' is distinct from 'false'::jsonb or coalesce(c.value->>'state','') not in ('structured_template_candidate','pending') then return false; end if;
   if c.value->>'state'='pending' then
     if nullif(btrim(c.value->>'reason'),'') is null then return false; end if;
   else
     if c.value->>'method' is distinct from 'structured-v1' or c.value->'fact_keys' is distinct from v_keys
     or c.value->>'license' is distinct from 'CC0-1.0' or c.value->>'name_source' is distinct from v_source
     or coalesce(c.value->>'city_label_source','') !~ ('^https://www\.wikidata\.org/wiki/'||(p_identity->>'cityQid')||'\?oldid=[1-9][0-9]*$')
     or jsonb_typeof(c.value->'name') is distinct from 'string' or nullif(btrim(c.value->>'name'),'') is null or length(c.value->>'name')>120
     or jsonb_typeof(c.value->'description') is distinct from 'string' or nullif(btrim(c.value->>'description'),'') is null or length(c.value->>'description')>600
     or c.value->>'name' ~ '[<>[:cntrl:]]' or c.value->>'description' ~ '[<>[:cntrl:]]'
     or (v_arch and coalesce(c.value->>'renderer_version','architecture-v2')<>'architecture-v2')
     or (not v_arch and c.value->>'renderer_version' is distinct from 'type-location-v1') then return false; end if;
   end if;
 end loop;
 return true;
end
$fn$;
revoke all on function public.smart_catalog_validate_structured_candidate_qa(text,bigint,text[],jsonb,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.smart_catalog_validate_structured_candidate_qa(text,bigint,text[],jsonb,jsonb,jsonb) to service_role;

create or replace function public.smart_catalog_finish_structured_profile_qa(p_qid text,p_lease uuid,p_state text,p_revision bigint,p_facts jsonb,p_candidates jsonb,p_reason text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare r public.smart_catalog_structured_profile_qa%rowtype; v_now timestamptz:=clock_timestamp(); v_registry text[];
begin
  if p_state is null or p_state not in ('candidate','needs_review','retry') then return false; end if;
  select * into r from public.smart_catalog_structured_profile_qa where source_qid=p_qid and lease_id=p_lease and state='running' for update;
  if not found or r.lease_until<=v_now then return false; end if;
  select catalog_languages into v_registry from public.smart_catalog_worker_control where id;
  if r.registry is distinct from v_registry then
    update public.smart_catalog_structured_profile_qa set state='retry',lease_id=null,lease_until=null,
      next_retry_at=v_now, last_reason='registry_changed' where source_qid=p_qid; return false;
  end if;
  if p_state='candidate' then
    if not coalesce(public.smart_catalog_validate_structured_candidate_qa(p_qid,p_revision,r.registry,p_facts,p_candidates,
       (select shared_fields->'identity' from public.smart_catalog_canonical_staging_qa where source_qid=p_qid)),false)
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
revoke all on function public.smart_catalog_finish_structured_profile_qa(text,uuid,text,bigint,jsonb,jsonb,text) from public,anon,authenticated;
grant execute on function public.smart_catalog_finish_structured_profile_qa(text,uuid,text,bigint,jsonb,jsonb,text) to service_role;
