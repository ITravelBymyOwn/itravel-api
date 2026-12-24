-- Read-only stage gate: distinguish evidence, missing, estimates, conflict and explicit approval.
-- Never converts candidate evidence into approval, and never publishes.
create view public.smart_catalog_staged_readiness_qa with (security_invoker=true) as
with base as (
 select s.source_qid,s.active_slot,s.shared_fields,s.source_review,s.translations,s.photo_sha256,
        c.catalog_languages, r.field_review,r.field_conflicts,r.current_sources,
        p.state profile_state,p.valid_until profile_valid_until,p.registry profile_registry,p.candidates,
        a.state photo_state,a.byte_size photo_bytes
 from public.smart_catalog_canonical_staging_qa s
 cross join public.smart_catalog_worker_control c
 left join public.smart_catalog_staged_field_reconciliation_qa r on r.source_qid=s.source_qid
 left join public.smart_catalog_structured_profile_qa p on p.source_qid=s.source_qid
 left join public.smart_catalog_staged_photo_asset_qa a on a.sha256=s.photo_sha256 and a.source_qid=s.source_qid
 where c.id
), langs as (
 select b.source_qid,
 count(*) filter(where b.translations->l.lang->>'validated'='true' and nullif(b.translations->l.lang->>'name','') is not null and nullif(b.translations->l.lang->>'description','') is not null) validated_languages,
 count(*) filter(where b.profile_state='candidate' and b.profile_valid_until>now() and b.profile_registry=b.catalog_languages and b.candidates->l.lang->>'state'='structured_template_candidate') structured_candidates,
 count(*) enabled_languages
 from base b cross join lateral unnest(b.catalog_languages) l(lang) group by b.source_qid
), fields as (
 select b.source_qid,b.active_slot, l.enabled_languages,l.validated_languages,l.structured_candidates, coalesce(b.field_conflicts,0) source_conflicts,
 jsonb_build_object(
  'identity',case when b.shared_fields->'identity'->>'qid'=b.source_qid and b.shared_fields->'identity'->>'locationStatus'='source_supported' then 'source_supported_review' else 'unknown_or_conflict' end,
  'coordinates',case when jsonb_typeof(b.shared_fields->'coordinates'->'lat')='number' and jsonb_typeof(b.shared_fields->'coordinates'->'lon')='number' then 'source_supported_review' else 'unknown' end,
  'categories',case when jsonb_typeof(b.shared_fields->'category_hints')='array' and b.shared_fields->'category_hints'<>'[]'::jsonb then 'candidate_review' else 'unknown' end,
  'tourism_relevance', coalesce(b.source_review->'fields'->'tourism_relevance'->>'state','unknown'),
  'languages',case when l.validated_languages=l.enabled_languages and l.enabled_languages>0 then 'explicit_translation_validated' when l.structured_candidates>0 then 'structured_template_unvalidated' else 'missing_or_unvalidated' end,
  'photo',case when b.photo_state='stored_private' then 'private_staged_not_published' else 'unknown_or_pending' end,
  'hours',case when exists(select 1 from jsonb_each(coalesce(b.field_review,'{}'::jsonb)) x where (x.key like 'weekly.%' or x.key='visit.lastEntryMinutesBeforeClose') and x.value->>'state'='conflict') then 'source_conflict'
       when coalesce(b.current_sources,0)>0 then 'source_candidate_review' else 'unknown_or_stale' end,
  'duration',coalesce(b.source_review->'fields'->'duration'->>'state','unknown'),
  'reservations',coalesce(b.field_review->'visit.individualReservationRequired'->>'state','unknown_or_stale'),
  'price',case when exists(select 1 from jsonb_each(coalesce(b.field_review,'{}'::jsonb)) x where x.key like 'visit.adultPrice%' and x.value->>'state'='conflict') then 'source_conflict' when exists(select 1 from jsonb_each(coalesce(b.field_review,'{}'::jsonb)) x where x.key like 'visit.adultPrice%' and x.value->>'state' in ('single_source_candidate','corroborated_source_candidate')) then 'source_candidate_review' else 'unknown_or_stale' end,
  'mobility',coalesce(b.source_review->'fields'->'mobility'->>'state','unknown'),
  'accessibility',coalesce(b.source_review->'fields'->'accessibility'->>'state','unknown'),
  'season',coalesce(b.source_review->'fields'->'season'->>'state','unknown'),
  'physical_difficulty',coalesce(b.source_review->'fields'->'physical_difficulty'->>'state','unknown'),
  'family_suitability',coalesce(b.source_review->'fields'->'family_suitability'->>'state','unknown')
 ) field_states
 from base b join langs l using(source_qid)
)
select f.*,case when f.source_conflicts>0 then 'blocked_source_conflict'
       when f.validated_languages<f.enabled_languages then 'blocked_language_validation'
       else 'blocked_editorial_and_publication_pipeline' end gate,
       false publication_authorized
from fields f;
revoke all on public.smart_catalog_staged_readiness_qa from public,anon,authenticated;
grant select on public.smart_catalog_staged_readiness_qa to service_role;
