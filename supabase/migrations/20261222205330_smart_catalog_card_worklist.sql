-- Read-only service-role worklist for catalog QA, calculated from current review payloads.
-- This view neither publishes nor validates community claims as facts. It makes the next
-- enrichment step observable; downstream workers must enforce their own source/identity gates.
create view public.smart_catalog_card_work_v1 with (security_invoker=true) as
with base as (
  select c.id as city_id,c.country_code,c.priority,x.ordinality as candidate_ordinal,
         x.item->'cardDraft' as d,ctl.catalog_languages
  from public.smart_catalog_cities c
  cross join public.smart_catalog_worker_control ctl
  cross join lateral jsonb_array_elements(case when jsonb_typeof(c.payload->'candidates')='array' then c.payload->'candidates' else '[]'::jsonb end)
    with ordinality x(item,ordinality)
  where c.status='review' and ctl.id=true and jsonb_typeof(x.item->'cardDraft')='object'
), candidates as (
  select city_id,country_code,priority,candidate_ordinal,d,catalog_languages,
         nullif(d->>'id','') as card_id,
         count(*) over (partition by city_id,d->>'id') as same_city_identity_count
  from base
), evidence as (
 select *,
        coalesce(d->'quality'->>'location','unknown') as location_state,
        coalesce(d->'planningDraft'->>'routeEligibility','unknown') as route_state,
        coalesce(d->'operationalEvidence'->>'availability','unknown') as availability_state,
        coalesce((d->'planningDraft'->'identity'->>'qid') ~ '^Q[1-9][0-9]*$',false) as canonical_identity_present,
        coalesce(jsonb_typeof(d->'officialWebsite')='string' and d->>'officialWebsite' ~ '^https://[^[:space:]]+$',false) as website_candidate_present,
        array(select l from unnest(catalog_languages) l where nullif(d->'description'->>l,'') is null or nullif(d->'labelByLanguage'->>l,'') is null order by l) as languages_missing,
        array(select l from unnest(catalog_languages) l where d->'sourceEvidence'->'languageEvidence'->l->>'description'='type_template' order by l) as languages_template,
        array(select distinct f from jsonb_array_elements_text(case when jsonb_typeof(d->'quality'->'planningGaps')='array' then d->'quality'->'planningGaps' else '[]'::jsonb end) f order by f) as planning_gaps
 from candidates
)
select city_id,country_code,priority,candidate_ordinal,card_id,location_state,route_state,availability_state,canonical_identity_present,same_city_identity_count,website_candidate_present,languages_missing,languages_template,planning_gaps,
       case
        when location_state='country_conflict' then 'country_conflict_review'
        when availability_state='closure_evidence_requires_review' then 'closure_review'
        when route_state='exclude_or_review' then 'type_relevance_review'
        when not canonical_identity_present or card_id is null or same_city_identity_count>1 then 'identity_review'
        when location_state<>'source_supported' or route_state<>'review_candidate' then 'identity_category_review'
        when website_candidate_present then 'verify_official_source'
        else 'discover_official_source'
       end as next_action,
       -- The current architecture has no complete, verified editorial publication pipeline.
       -- This worklist cannot change a draft's publication status.
       false as publication_authorized
from evidence;
revoke all on public.smart_catalog_card_work_v1 from public,anon,authenticated;
grant select on public.smart_catalog_card_work_v1 to service_role;
comment on view public.smart_catalog_card_work_v1 is 'Service-only derived review worklist; no source verification or publication action.';
