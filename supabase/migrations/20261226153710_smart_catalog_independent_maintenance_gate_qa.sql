-- Independent maintenance lane for the existing QA cron. No new cron jobs,
-- no changes to claim pacing, daily caps, secrets, or production scheduling.
create index if not exists smart_catalog_photo_queue_item_id_idx
 on public.smart_catalog_photo_queue(item_id);
create index if not exists smart_catalog_mobility_pending_idx
 on public.smart_catalog_cities(priority,created_at,id)
 where status='review' and payload->>'status'='review'
 and payload->>'approvedAt' is null and payload->>'reviewedAt' is null
 and payload->'mobilitySummary'->>'version' is null;

create or replace function public.smart_catalog_maintenance_due_qa()
returns boolean language plpgsql stable security invoker set search_path='' as $$
begin
 -- Do not start a maintenance-only dispatch while a live source lease exists.
 if not exists(select 1 from public.smart_catalog_worker_control where id=true)
 or exists(select 1 from public.smart_catalog_cities where status='researching' and coalesce(lease_until,updated_at+interval '5 minutes')>now())
 or exists(select 1 from public.smart_catalog_photo_queue where status='pending' and lease_until>now())
 then return false; end if;
 -- Historical mobility is deterministic, uses saved data and is independent of budgets.
 if exists(select 1 from public.smart_catalog_cities where status='review' and payload->>'status'='review'
 and payload->>'approvedAt' is null and payload->>'reviewedAt' is null
 and payload->'mobilitySummary'->>'version' is null)
 then return true; end if;
 -- Refill only when the photo lane is empty and its existing budget/pace permit a claim.
 if exists(select 1 from public.smart_catalog_photo_queue where status='pending')
 or not exists(select 1 from public.smart_catalog_worker_control where id=true
 and (photo_budget_day<>(now() at time zone 'UTC')::date or photo_attempts_today<96)
 and (last_photo_claim_at is null or last_photo_claim_at<=now()-interval '14 minutes'))
 then return false; end if;
 -- Exact same eligibility constraints as v18, short-circuit on the first candidate.
 return exists(
 select 1 from public.smart_catalog_cities c
 cross join lateral jsonb_array_elements(case when jsonb_typeof(c.payload->'candidates')='array'
 then c.payload->'candidates' else '[]'::jsonb end) x(item)
 cross join lateral (select x.item->'cardDraft' d,x.item->>'qid' qid,btrim(x.item->'labels'->>'en') subject) a
 where c.status='review' and c.payload->>'status'='review' and c.payload->>'approvedAt' is null and c.payload->>'reviewedAt' is null
 and c.payload->>'cityQid' ~ '^Q[1-9][0-9]*$' and c.payload->>'countryQid' ~ '^Q[1-9][0-9]*$'
 and a.qid ~ '^Q[1-9][0-9]*$'
 and x.item->>'status'='review' and a.d->>'status'='review'
 and x.item->>'approvedAt' is null and a.d->>'approvedAt' is null
 and x.item->>'source'='https://www.wikidata.org/wiki/'||a.qid and a.d->>'id'=lower(a.qid)
 and a.d->'quality'->>'location'='source_supported'
 and a.d->'planningDraft'->>'routeEligibility'='review_candidate'
 and a.d->'planningDraft'->'identity'->>'qid'=a.qid
 and a.d->'planningDraft'->'identity'->>'cityQid'=c.payload->>'cityQid'
 and a.d->'sourceEvidence'->'countryQids'=jsonb_build_array(c.payload->>'countryQid')
 and coalesce(a.d#>'{operationalEvidence,fields,dissolutionOrDemolition,claims}','[]'::jsonb)='[]'::jsonb
 and char_length(a.subject) between 1 and 120 and a.subject !~ '[<>[:cntrl:]]'
 and not exists(select 1 from public.smart_catalog_photo_queue q where q.item_id=lower(a.qid))
 and (select count(*) from jsonb_array_elements(case when jsonb_typeof(c.payload->'candidates')='array'
 then c.payload->'candidates' else '[]'::jsonb end) y(item) where y.item->>'qid'=a.qid)=1
 );
end $$;
revoke all on function public.smart_catalog_maintenance_due_qa() from public,anon,authenticated,service_role;

-- Preserve the existing command verbatim and append an independent OR predicate.
-- Only change the named QA job pointing to the verified QA endpoint.
do $$
declare j record; suffix constant text:=' or public.smart_catalog_maintenance_due_qa();';
begin
 select jobid,command,schedule,active into j from cron.job
 where jobname='itbmo-smart-catalog-qa-v2' and command like '%https://gpfoqnnznncqisunmrlc.supabase.co/functions/v1/smart-catalog-worker%';
 if not found then return; end if;
 if j.command like '%public.smart_catalog_maintenance_due_qa()%' then return; end if;
 if j.schedule<>'*/5 * * * *' or not j.active or md5(j.command)<>'f8d8d8a42738deee191888e5076f9fdc' then
 raise exception 'Unexpected QA schedule or command; inspect before modifying'; end if;
 perform cron.alter_job(job_id:=j.jobid,command:=regexp_replace(j.command,';[[:space:]]*$','')||suffix);
end $$;
