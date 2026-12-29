-- Progressive discovery layer; source rows remain authoritative.
-- No automated itinerary approval, no duplicate storage, no AI calls.
create or replace view public.smart_catalog_progressive_cards_v1
with (security_invoker = true) as
with raw as (
  select c.id as city_id,c.updated_at as source_updated_at,
    c.payload->>'cityQid' as city_qid,c.payload->>'countryQid' as country_qid,
    e.value as candidate,e.ordinality as ordinal
  from public.smart_catalog_cities c
  cross join lateral jsonb_array_elements(
    case when jsonb_typeof(c.payload->'candidates')='array'
    then c.payload->'candidates' else '[]'::jsonb end
  ) with ordinality as e(value,ordinality)
  where c.status in ('review','published')
), evidence as not materialized (
  select *,candidate->>'qid' as qid,candidate->>'source' as source,
    candidate#>'{cardDraft,planningDraft}' as planning,
    candidate#>'{cardDraft,quality}' as quality,
    candidate#>'{cardDraft,operationalEvidence}' as op
  from raw
), eligible as (
  select * from evidence
  where qid ~ '^Q[1-9][0-9]*$'
    and city_qid ~ '^Q[1-9][0-9]*$' and country_qid ~ '^Q[1-9][0-9]*$'
    and source='https://www.wikidata.org/wiki/'||qid
    and planning#>>'{identity,qid}'=qid
    and planning#>>'{identity,namespace}'='wikidata'
    and planning#>>'{identity,source}'=source
    and planning#>>'{identity,cityQid}'=city_qid
    and planning#>>'{identity,countryQid}'=country_qid
    and planning#>>'{identity,locationStatus}'='source_supported'
    and coalesce(planning->>'routeEligibility','')<>'exclude_or_review'
    and coalesce(planning->'exclusionReasons','[]'::jsonb)='[]'::jsonb
    and coalesce(quality->>'location','')<>'country_conflict'
    and not (coalesce(quality->'hardBlockers','[]'::jsonb) ?| array['identity_name','location','non_visit_type'])
    and coalesce(op->>'availability','')<>'closure_evidence_requires_review'
    and coalesce(op#>'{fields,dissolutionOrDemolition,claims}','[]'::jsonb)='[]'::jsonb
    -- Do not publish conflicting duplicate records from the same city.
    and not exists (
      select 1 from evidence d where d.city_id=evidence.city_id and d.qid=evidence.qid
      and d.ordinal<>evidence.ordinal and (
        d.planning->'identity' is distinct from evidence.planning->'identity'
        or coalesce(d.planning->>'routeEligibility','')='exclude_or_review'
        or coalesce(d.planning->'exclusionReasons','[]'::jsonb)<>'[]'::jsonb
        or coalesce(d.quality->>'location','')='country_conflict'
        or coalesce(d.quality->'hardBlockers','[]'::jsonb) ?| array['identity_name','location','non_visit_type']
        or coalesce(d.op->>'availability','')='closure_evidence_requires_review'
        or coalesce(d.op#>'{fields,dissolutionOrDemolition,claims}','[]'::jsonb)<>'[]'::jsonb
      )
    )
), localized as (
  select e.*, l.labels,l.first_label,d.descriptions,k.categories
  from eligible e
  cross join lateral (
    select coalesce(jsonb_object_agg(lang,value),'{}'::jsonb) as labels,
      (array_agg(value order by lang))[1] as first_label
    from (
      select distinct on (lower(key)) lower(key) as lang,
        left(btrim(regexp_replace(value#>>'{}','[[:cntrl:][:space:]]+',' ','g')),240) as value
      from jsonb_each(case when jsonb_typeof(e.candidate->'labels')='object' then e.candidate->'labels' else '{}'::jsonb end)
      where key ~* '^[a-z]{2,3}(-[a-z0-9]{2,8}){0,2}$' and jsonb_typeof(value)='string'
        and btrim(regexp_replace(value#>>'{}','[[:cntrl:][:space:]]+',' ','g'))<>''
      order by lower(key),key
    ) v
  ) l
  cross join lateral (
    select coalesce(jsonb_object_agg(lang,value),'{}'::jsonb) as descriptions
    from (
      select distinct on (lower(key)) lower(key) as lang,
        left(btrim(regexp_replace(value#>>'{}','[[:cntrl:][:space:]]+',' ','g')),240) as value
      from jsonb_each(case when jsonb_typeof(e.candidate->'descriptions')='object' then e.candidate->'descriptions' else '{}'::jsonb end)
      where key ~* '^[a-z]{2,3}(-[a-z0-9]{2,8}){0,2}$' and jsonb_typeof(value)='string'
        and btrim(regexp_replace(value#>>'{}','[[:cntrl:][:space:]]+',' ','g'))<>''
      order by lower(key),key
    ) v
  ) d
  cross join lateral (
    select coalesce(jsonb_agg(value order by ordinal),'[]'::jsonb) as categories
    from jsonb_array_elements(case when jsonb_typeof(e.candidate#>'{cardDraft,categories}')='array'
      then e.candidate#>'{cardDraft,categories}' else '[]'::jsonb end) with ordinality as k(value,ordinal)
    where jsonb_typeof(value)='string' and value#>>'{}' ~ '^[a-z_]{1,40}$'
  ) k
)
select distinct on (city_id,qid)
  city_id,qid as source_qid,source_updated_at,ordinal as source_order,
  jsonb_build_object('id',qid,'name',left(coalesce(labels->>'en',labels->>'es',first_label),120),
    'labels',labels,'descriptions',descriptions,'categories',categories,'source',source,
    'status','provisional','fieldStates',jsonb_build_object(
      'identity','source_supported','location','source_supported','category','source_type_hint',
      'availability','unverified','hours','unverified','duration','unverified','photo','pending')) as card
from localized where first_label is not null and jsonb_array_length(categories)>0
order by city_id,qid,ordinal;
revoke all on public.smart_catalog_progressive_cards_v1 from public,anon,authenticated,service_role;
grant select on public.smart_catalog_progressive_cards_v1 to service_role;
comment on view public.smart_catalog_progressive_cards_v1 is
'Service-only discovery cards derived from persisted source evidence; not operational approval. No global limit. Tracks source updates without new jobs or storage.';
