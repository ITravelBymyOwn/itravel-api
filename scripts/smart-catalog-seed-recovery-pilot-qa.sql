-- QA only: manually requeue at most three previously unresolved, empty, unapproved review rows.
-- Do not run against production. Existing worker budget and attempts are not changed.
with eligible as (
 select id from public.smart_catalog_cities
 where status='review' and seed_qid ~ '^Q[1-9][0-9]*$'
 and payload->>'cityQid' is null and payload->'candidates'='[]'::jsonb
 and coalesce(payload->'serviceCandidates','[]'::jsonb)='[]'::jsonb
 and attempt_count<3 and lease_id is null
 and payload->>'reason' in ('ambiguous_or_missing_city','unverified_city_identity','conflicting_city_identity')
 and not(payload ?| array['approvedAt','reviewedAt'])
 and (research_evidence is null or jsonb_typeof(research_evidence)='object')
 and not(coalesce(research_evidence,'{}'::jsonb) ? 'seedIdentityRecoveryV1')
 order by priority,created_at,id limit 3 for update skip locked
), changed as (
 update public.smart_catalog_cities c set status='queued',retry_after=null,updated_at=now(),
 research_evidence=coalesce(c.research_evidence,'{}'::jsonb)||jsonb_build_object('seedIdentityRecoveryV1',jsonb_build_object('priorPayload',c.payload,'priorUpdatedAt',c.updated_at,'requeuedAt',now(),'priorAttemptCount',c.attempt_count))
 from eligible e where c.id=e.id and c.status='review' returning c.city_name,c.country_code,c.attempt_count
) select * from changed;
