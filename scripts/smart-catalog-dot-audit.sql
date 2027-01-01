-- Read-only audit for dot. Execute ONLY in Supabase QA (gpfoqnnznncqisunmrlc).
-- No secrets, user data, or manual mutation. Cron success means dispatch only.
with
-- Atomic regular schedule assessment: never stitch an opening from one source to a closing from another.
-- Candidate evidence only; holidays, split intervals, overnight or date-specific rules remain outside this gate.
schedule_cards as (select source_qid,city_id,card_id from public.smart_catalog_canonical_staging_qa),
schedule_latest as (
 select distinct on (s.source_qid,o.adapter) s.source_qid,o.adapter,o.source_url,o.state,o.checked_at,o.valid_until,o.evidence->'fields'->'regularWeeklyHours' days
 from schedule_cards s join public.smart_catalog_official_source_observations o on s.source_qid=o.source_qid and s.city_id=o.city_id and s.card_id=o.card_id
 order by s.source_qid,o.adapter,o.checked_at desc,o.observed_day desc
),
schedule_current as (
 select source_qid,adapter,source_url,days from schedule_latest
 where state='source_evidence' and checked_at<=now() and valid_until>now()
),
schedule_weekdays(day,ord) as (values ('Monday',1),('Tuesday',2),('Wednesday',3),('Thursday',4),('Friday',5),('Saturday',6),('Sunday',7)),
schedule_observed as (
 select c.source_qid,c.adapter,c.source_url,d.item->>'day' as day,
 case
  when d.item->>'state'='closed' and not(d.item ? 'opens' or d.item ? 'closes') then jsonb_build_object('state','closed')
  when d.item->>'state'='open' and d.item->>'opens' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
   and d.item->>'closes' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
   and d.item->>'opens' < d.item->>'closes' then jsonb_build_object('state','open','opens',d.item->>'opens','closes',d.item->>'closes')
  else null end tuple
 from schedule_current c cross join lateral jsonb_array_elements(case when jsonb_typeof(c.days)='array' then c.days else '[]'::jsonb end) d(item)
 where d.item->>'day' in (select day from schedule_weekdays)
),
schedule_per_adapter as (
 select source_qid,adapter,source_url,day,
 case when count(*)=1 and count(tuple)=1 then (jsonb_agg(tuple)->0) else null end tuple
 from schedule_observed group by source_qid,adapter,source_url,day
),
schedule_daily as (
 select s.source_qid,w.day,w.ord,count(a.adapter) observations,count(a.adapter) filter(where a.tuple is null) invalid_observations,
 count(distinct a.tuple) distinct_schedules,count(distinct a.source_url) filter(where a.tuple is not null) supporting_urls,
 coalesce(jsonb_agg(distinct a.tuple) filter(where a.tuple is not null),'[]'::jsonb) alternatives
 from schedule_cards s cross join schedule_weekdays w left join schedule_per_adapter a on a.source_qid=s.source_qid and a.day=w.day
 group by s.source_qid,w.day,w.ord
),
schedule_classified as (
 select *,case when distinct_schedules>1 then 'conflict'
  when invalid_observations>0 then 'unsupported_or_incomplete'
  when observations=0 then 'missing_current_day'
  when distinct_schedules=1 and supporting_urls>=2 then 'corroborated_day_candidate'
  when distinct_schedules=1 and supporting_urls=1 then 'single_source_day_candidate'
  else 'missing_current_day' end state
 from schedule_daily
),
schedule_completion as (
 select source_qid,
 count(*) filter(where state='conflict') conflict_days,
 count(*) filter(where state='unsupported_or_incomplete') incomplete_days,
 count(*) filter(where state='missing_current_day') missing_days,
 count(*) filter(where state='single_source_day_candidate') single_source_days,
 count(*) filter(where state='corroborated_day_candidate') corroborated_days,
 jsonb_agg(jsonb_build_object('day',day,'state',state,'supporting_urls',supporting_urls,'invalid_observations',invalid_observations,'alternatives',alternatives) order by ord) days,
 case when count(*) filter(where state='conflict')>0 then 'blocked_conflict'
  when count(*) filter(where state in ('unsupported_or_incomplete','missing_current_day'))>0 then 'blocked_incomplete'
  when count(*) filter(where state='single_source_day_candidate')>0 then 'needs_corroboration'
  else 'weekly_candidate_only' end weekly_state,
 false publication_authorized
 from schedule_classified group by source_qid
),
city_counts as (select status,count(*) n from public.smart_catalog_cities group by status),
country_coverage as (
 select country_code,count(*) total,
 count(*) filter(where status='published') published,
 count(*) filter(where status='review') researched,
 count(*) filter(where status='queued' and attempt_count<3 and coalesce(retry_after,now())<=now()) eligible_pending
 from public.smart_catalog_cities group by country_code
),
queue_coverage as (
 select count(*) filter(where status='queued' and attempt_count<3 and coalesce(retry_after,now())<=now()) eligible,
 count(*) filter(where status='queued' and (attempt_count>=3 or coalesce(retry_after,now())>now())) delayed_or_exhausted,
 count(*) filter(where seed_qid is not null and created_at>=date_trunc('day',now() at time zone 'UTC') at time zone 'UTC') seeded_today,
 count(*) filter(where status='review' and seed_qid is not null and payload->>'cityQid' is distinct from seed_qid) seed_identity_mismatches,
 count(*) filter(where status='review' and seed_qid is not null and payload->>'cityQid' is null) seed_identity_unresolved,
 count(*) filter(where status='review' and seed_qid is not null and payload->>'cityQid' is not null and payload->>'cityQid' <> seed_qid) seed_identity_conflicting,
 count(*) filter(where payload->'cityIdentityEvidence'->>'method'='seed_qid_country_coordinate' and payload->>'cityQid'=seed_qid) seed_identity_verified_v1
 from public.smart_catalog_cities
),
photo_counts as (select status,count(*) n from public.smart_catalog_photo_queue group by status),
review as (select payload from public.smart_catalog_cities where status='review'),
quality as (select payload->'qualitySummary' q from review),
review_photo_candidates as (select x.item from review cross join lateral jsonb_array_elements(case when jsonb_typeof(payload->'candidates')='array' then payload->'candidates' else '[]'::jsonb end) x(item)),
facts as (select payload->'operationalSummary' f from review),
backfill as (select payload->'operationalBackfill' b from review),
control as (select budget_day,attempts_today,last_city_claim_at,photo_budget_day,photo_attempts_today,last_photo_claim_at,catalog_languages,city_speed_pilot_until,case when city_speed_pilot_until>now() then 144 else 96 end as effective_city_daily_limit from public.smart_catalog_worker_control where id),
language_rows as (select unnest(catalog_languages) lang from control),
review_cards as (select x.item->'cardDraft' d from review cross join lateral jsonb_array_elements(case when jsonb_typeof(payload->'candidates')='array' then payload->'candidates' else '[]'::jsonb end) x(item) where x.item ? 'cardDraft'),
draft_timestamps as (select d,case when pg_input_is_valid(d->'sourceEvidence'->>'observedAt','timestamp with time zone') then (d->'sourceEvidence'->>'observedAt')::timestamptz end observed_at from review_cards),
canonical_counts as (select d->'planningDraft'->'identity'->>'qid' qid,count(*) n from review_cards where d->'planningDraft'->'identity'->>'qid' ~ '^Q[1-9][0-9]*$' group by 1),
language_coverage as (
 select lang,count(*) filter(where d->'sourceEvidence'->'languageEvidence'->lang->>'description'='source') source_descriptions,
 count(*) filter(where d->'sourceEvidence'->'languageEvidence'->lang->>'description'='type_template') template_descriptions,
 count(*) filter(where nullif(d->'description'->>lang,'') is null or nullif(d->'labelByLanguage'->>lang,'') is null) incomplete_cards
 from review_cards cross join language_rows group by lang
),
published_language_gaps as (
 select lang,count(*) cities_with_gaps from language_rows cross join public.smart_catalog_cities c
 where status='published' and (
 exists(select 1 from jsonb_array_elements(coalesce(payload->'attractions','[]'::jsonb)||coalesce(payload->'excursions','[]'::jsonb)||coalesce(payload->'areas','[]'::jsonb)) item where nullif(item->'description'->>lang,'') is null)
 or exists(select 1 from unnest(array['transport','season','lodging']) g where nullif(payload->'guidance'->g->>lang,'') is null))
 group by lang
),
expected_jobs(jobname,schedule,max_age) as (values
 ('itbmo-smart-catalog-qa-v2','*/5 * * * *',interval '15 minutes'),
 ('itbmo-smart-catalog-language-qa','12,42 * * * *',interval '75 minutes'),
 ('itbmo-smart-catalog-operational-qa','8,38 * * * *',interval '75 minutes'),
 ('itbmo-smart-catalog-photo-prepare-qa','2,17,32,47 * * * *',interval '45 minutes'),
 ('itbmo-smart-catalog-official-source-qa','23 3 * * *',interval '26 hours'),
 ('itbmo-smart-catalog-structured-profile-qa','23 4 * * *',interval '26 hours')
),
jobs as (
 select coalesce(e.jobname,j.jobname) jobname,coalesce(j.active,false) active,j.schedule,e.schedule expected_schedule,e.max_age,
 (select count(*) from cron.job_run_details d where d.jobid=j.jobid and d.start_time>now()-interval '24 hours' and d.status='succeeded') successful_dispatches_24h,
 (select max(d.start_time) from cron.job_run_details d where d.jobid=j.jobid and d.status='succeeded') last_dispatch_success,
 (select count(*) from cron.job_run_details d where d.jobid=j.jobid and d.start_time>now()-interval '24 hours' and d.status='failed') failed_dispatches_24h
 from expected_jobs e full join cron.job j using(jobname) where e.jobname is not null or j.jobname like 'itbmo-smart-catalog%'
),
projection as (
 select count(*) cards,count(distinct city_id) cities,count(*)-count(distinct (city_id,source_qid)) duplicates,
 count(*) filter(where jsonb_typeof(card->'photo')='object') cards_with_photo
 from public.smart_catalog_progressive_cards_v1
),
storage_usage as (select count(*) objects,coalesce(sum((metadata->>'size')::bigint),0) bytes from storage.objects where bucket_id='itbmo-smart-catalog-photo-qa')
select jsonb_build_object(
 'checked_at',now(),
 'city_statuses',(select jsonb_object_agg(status,n) from city_counts),
 'demand_backlog',jsonb_build_object(
   'states',(select coalesce(jsonb_object_agg(status,n),'{}'::jsonb) from (select status,count(*) n from public.smart_catalog_demand_items group by status) d),
   'eligible_review_city',(select count(*) from public.smart_catalog_demand_items d join public.smart_catalog_cities c on c.id=d.city_id where d.status='review' and c.status='review'),
   'published_city_separate_review',(select count(*) from public.smart_catalog_demand_items d join public.smart_catalog_cities c on c.id=d.city_id where d.status='review' and c.status='published'),
   'queued_city_waiting',(select count(*) from public.smart_catalog_demand_items d join public.smart_catalog_cities c on c.id=d.city_id where d.status='review' and c.status='queued')
 ),
 'global_coverage',jsonb_build_object(
   'country_codes',(select count(*) from country_coverage),
   'one_destination',(select count(*) from country_coverage where total=1),
   'up_to_three',(select count(*) from country_coverage where total<=3),
   'up_to_five',(select count(*) from country_coverage where total<=5),
   'without_researched',(select count(*) from country_coverage where researched+published=0),
   'without_eligible_pending',(select count(*) from country_coverage where eligible_pending=0),
   'queue',(select to_jsonb(queue_coverage) from queue_coverage),
   'floor',300,'target',450,'daily_global_seed_cap',160,
   'suggested_refill',(select greatest(0,least(450-eligible,160-seeded_today)) from queue_coverage),
   'coverage_review_shortlist',(select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) from (
      select * from country_coverage where eligible_pending=0 order by total,researched+published,country_code limit 25
   ) x)
 ),

 'photo_statuses',(select jsonb_object_agg(status,n) from photo_counts),
 'draft_photo_evidence',(select jsonb_build_object('candidates_with_filename',count(*) filter(where nullif(item->>'photoCandidate','') is not null),'with_photo_metadata',count(*) filter(where jsonb_typeof(item->'photoEvidence')='object'),'license_and_author_signals',count(*) filter(where nullif(item->'photoEvidence'->>'licenseUrl','') is not null and nullif(item->'photoEvidence'->>'authorMetadata','') is not null),'ready',count(*) filter(where item->'photoEvidence'->>'status'='ready')) from review_photo_candidates),
 'control',(select to_jsonb(control) from control),
 'cron_dispatch',(select jsonb_agg(to_jsonb(jobs) order by jobname) from jobs),
 'progressive_projection',(select to_jsonb(projection) from projection),
 -- Rank only existing source-backed progressive cards; this is a read-only
 -- enrichment shortlist, not a publication or worker queue. Demand first,
 -- then official source readiness, country and category diversity.
 'progressive_enrichment_priority',(with useful as (
 select p.city_id,p.source_qid,p.source_order,p.card,w.country_code,w.priority,w.next_action,
  coalesce(p.card->'categories'->>0,'unclassified') category_hint,
  (select count(*) from jsonb_each(coalesce(p.card->'descriptions','{}'::jsonb)) d(k,v) where jsonb_typeof(v)='string' and nullif(btrim(v#>>'{}'),'') is not null) source_desc_count,
  (select count(*) from unnest(ctl.catalog_languages) l where nullif(p.card->'descriptions'->>l,'') is not null and nullif(p.card->'labels'->>l,'') is not null) enabled_source_texts,
  cardinality(ctl.catalog_languages) enabled_languages
 from public.smart_catalog_progressive_cards_v1 p
 join public.smart_catalog_card_work_v1 w on w.city_id=p.city_id and w.card_id=lower(p.source_qid) and w.candidate_ordinal=p.source_order
 cross join public.smart_catalog_worker_control ctl
 where ctl.id
), eligible as (
 select *,case when next_action='verify_official_source' then 0 when next_action='discover_official_source' then 1 else 2 end action_rank,
 case when priority=0 then 0 else 1 end demand_rank
 from useful where next_action in ('verify_official_source','discover_official_source') and source_desc_count>0
), ranked as (
 select *,row_number() over(partition by demand_rank,action_rank,country_code order by source_order,priority,source_qid) country_rank,
 row_number() over(partition by demand_rank,action_rank,category_hint order by source_order,priority,source_qid) category_rank
 from eligible
)
select jsonb_build_object('projection_with_worklist',(select count(*) from useful),
 'source_useful',(select count(*) from useful where source_desc_count>0),
 'source_texts_all_enabled_languages',(select count(*) from useful where enabled_source_texts=enabled_languages and enabled_languages>0),
 'useful_not_yet_full',(select count(*) from useful where source_desc_count>0 and enabled_source_texts<enabled_languages),
 'enrichment_candidates',(select count(*) from eligible),
 'action_counts',(select coalesce(jsonb_object_agg(next_action,n),'{}'::jsonb) from (select next_action,count(*) n from eligible group by next_action)x),
 'shortlist',(select coalesce(jsonb_agg(to_jsonb(s)),'[]'::jsonb) from (select city_id,source_qid,country_code,category_hint,next_action,demand_rank,source_order,enabled_source_texts,enabled_languages from ranked order by demand_rank,action_rank,country_rank,category_rank,source_order,priority,source_qid limit 25)s))),
 'language_coverage',(select jsonb_agg(to_jsonb(language_coverage) order by lang) from language_coverage),
 'published_language_gaps',(select coalesce(jsonb_agg(to_jsonb(published_language_gaps)),'[]'::jsonb) from published_language_gaps),
 'languages_pending_refresh',(select count(*) from review,control where not(to_jsonb(catalog_languages) <@ coalesce(nullif(payload->'requestedLanguages','null'::jsonb),'[]'::jsonb))),
 'languages_exhausted',(select count(*) from review,control where payload->'languageBackfill'->>'signature'=array_to_string(catalog_languages,',') and (payload->'languageBackfill'->>'state'='needs_review' or (payload->'languageBackfill'->>'attempts')::int>=3 and payload->'languageBackfill'->>'state' in ('running','retry'))),
 'drafts',jsonb_build_object(
  'assessed',(select coalesce(sum((q->>'assessed')::int),0) from quality),
  'six_language_drafts',(select coalesce(sum((q->>'sixLanguageDrafts')::int),0) from quality),
  'route_review_candidates',(select coalesce(sum((q->>'routeReviewCandidates')::int),0) from quality),
  'publication_ready',(select coalesce(sum((q->>'readyForPublication')::int),0) from quality)),
 'operational_evidence',jsonb_build_object(
  'cities_checked',(select count(*) from facts where f->>'version'='1'),
  'candidates_checked',(select coalesce(sum((f->>'checked')::int),0) from facts),
  'candidates_with_evidence',(select coalesce(sum((f->>'withEvidence')::int),0) from facts),
  'closure_evidence_candidates',(select coalesce(sum((f->'fields'->>'dissolutionOrDemolition')::int),0) from facts),
  'legacy_backlog',(select count(*) from review where not(payload ? 'operationalSummary') and not(payload ? 'operationalBackfill')),
  'retry',(select count(*) from backfill where b->>'state'='retry'),
  'needs_review_or_exhausted',(select count(*) from backfill where b->>'state'='needs_review' or (b->>'state'='running' and (b->>'attempts')::int>=3 and (b->>'nextAttemptAt')::timestamptz<=now()))),
 'storage',(select to_jsonb(storage_usage) from storage_usage),
 'draft_photo_worklist',(select coalesce(jsonb_object_agg(photo_next_action,n),'{}'::jsonb) from (select photo_next_action,count(*) n from public.smart_catalog_draft_photo_work_v1 group by photo_next_action) p),
 'photo_visual_review_worklist',jsonb_build_object('eligible_cards',(select count(*) from public.smart_catalog_photo_visual_review_qa),'by_priority',(select coalesce(jsonb_object_agg(evidence_priority,n),'{}'::jsonb) from (select evidence_priority,count(*) n from public.smart_catalog_photo_visual_review_qa group by evidence_priority) p),'authorized',(select count(*) from public.smart_catalog_photo_visual_review_qa where photo_approved or publication_authorized)),
 'card_worklist',(select coalesce(jsonb_object_agg(next_action,n),'{}'::jsonb) from (select next_action,count(*) n from public.smart_catalog_card_work_v1 group by next_action) w),
 'official_source_observations',jsonb_build_object('total',(select count(*) from public.smart_catalog_official_source_observations),'current_source_evidence',(select count(*) from public.smart_catalog_official_source_observations where state='source_evidence' and valid_until>now()),'latest_checked',(select max(checked_at) from public.smart_catalog_official_source_observations)),
 'completion_flow',jsonb_build_object(
  'draft_rows',(select count(*) from review_cards),
  'canonical_qids',(select count(*) from canonical_counts),
  'qid_rows_beyond_one',(select coalesce(sum(n-1),0) from canonical_counts),
  'observed_in_24h',(select count(*) from draft_timestamps where observed_at>now()-interval '24 hours'),
  'older_than_24h',(select count(*) from draft_timestamps where observed_at<=now()-interval '24 hours'),
  'oldest_observed_at',(select min(observed_at) from draft_timestamps),
  'unmeasured_age',(select count(*) from draft_timestamps where observed_at is null),
  'source_evidence_last_24h',(select count(*) from public.smart_catalog_official_source_observations where state='source_evidence' and checked_at>now()-interval '24 hours'),
  'draft_photo_observations',(select count(*) from public.smart_catalog_draft_photo_observations),
  'unique_observed_media',(select count(distinct media_id) from public.smart_catalog_draft_photo_observations),
  'new_draft_photo_observations_24h',(select count(*) from public.smart_catalog_draft_photo_observations where checked_at>now()-interval '24 hours'),
  'draft_photo_approvals',(select count(*) from public.smart_catalog_draft_photo_work_v1 where photo_approved)),
 'photo_preparation',jsonb_build_object(
 'enabled',(select enabled from public.smart_catalog_photo_prepare_control where id),
 'prepared',(select count(*) from public.smart_catalog_photo_prepared where state='prepared'),
 'ready_not_prepared',(select count(*) from public.smart_catalog_photo_queue q left join public.smart_catalog_photo_prepared p using(city_id,item_id) where q.status='ready' and p.state is distinct from 'prepared'),
 'stored_private_unlinked',(select count(*) from public.smart_catalog_staged_photo_asset_qa a where a.state='stored_private' and not exists(select 1 from public.smart_catalog_canonical_staging_qa c where c.source_qid=a.source_qid and c.photo_sha256=a.sha256)),
 'reviewed_private_object_pending_finalize',(select count(*) from public.smart_catalog_staged_photo_asset_qa a where a.state='visual_reviewed' and exists(select 1 from storage.objects o where o.bucket_id='itbmo-smart-catalog-photo-qa' and o.name=a.object_key and o.metadata->>'size'=a.byte_size::text and o.metadata->>'mimetype'='image/webp')),
 'reviewed_without_matching_private_object',(select count(*) from public.smart_catalog_staged_photo_asset_qa a where a.state='visual_reviewed' and not exists(select 1 from storage.objects o where o.bucket_id='itbmo-smart-catalog-photo-qa' and o.name=a.object_key and o.metadata->>'size'=a.byte_size::text and o.metadata->>'mimetype'='image/webp')),
 'private_reuse_scope','visually_reviewed_exact_private_object_readback',
 'atomic_finalize_service_only',has_function_privilege('service_role','public.smart_catalog_finalize_staged_photo_qa(jsonb,jsonb,jsonb)','execute') and not has_function_privilege('anon','public.smart_catalog_finalize_staged_photo_qa(jsonb,jsonb,jsonb)','execute') and not has_function_privilege('authenticated','public.smart_catalog_finalize_staged_photo_qa(jsonb,jsonb,jsonb)','execute')),
 'canonical_staging',jsonb_build_object(
 'active_cards',(select count(*) from public.smart_catalog_canonical_staging_qa),
 'active_slots_max',3,
 'stored_private_unique_photos',(select count(*) from public.smart_catalog_staged_photo_asset_qa where state='stored_private'),
 'stored_private_photo_bytes',(select coalesce(sum(byte_size),0) from public.smart_catalog_staged_photo_asset_qa where state='stored_private'),
 'linked_cards',(select count(*) from public.smart_catalog_canonical_staging_audit_qa where photo_asset_state='stored_private'),
 'cards_with_hours_conflict',(select count(*) from public.smart_catalog_canonical_staging_qa where source_review->'fields'->'hours'->>'state'='conflict'),
 'publication_authorized',(select count(*) from public.smart_catalog_canonical_staging_qa where publication_authorized),
 'coverage',(select coalesce(jsonb_agg(jsonb_build_object('source_qid',source_qid,'language_coverage',language_coverage)),'[]'::jsonb) from public.smart_catalog_canonical_staging_audit_qa)),
 'field_reconciliation',jsonb_build_object('cards_with_conflict',(select count(*) from public.smart_catalog_staged_field_reconciliation_qa where state='conflict'),'field_conflicts',(select coalesce(sum(field_conflicts),0) from public.smart_catalog_staged_field_reconciliation_qa),'stale_or_failed_sources',(select coalesce(sum(stale_or_failed_sources),0) from public.smart_catalog_staged_field_reconciliation_qa),'source_states',(select coalesce(jsonb_agg(jsonb_build_object('source_qid',source_qid,'state',state,'current_sources',current_sources,'field_conflicts',field_conflicts)),'[]'::jsonb) from public.smart_catalog_staged_field_reconciliation_qa)),
 'structured_profiles',jsonb_build_object('rows',(select count(*) from public.smart_catalog_structured_profile_qa),'states',(select coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) from (select state,count(*) n from public.smart_catalog_structured_profile_qa group by state) t),'language_candidates',(select coalesce(jsonb_agg(to_jsonb(v)),'[]'::jsonb) from public.smart_catalog_structured_profile_audit_qa v),'publication_authorized',(select count(*) from public.smart_catalog_structured_profile_qa where publication_authorized),'expired_leases',(select count(*) from public.smart_catalog_structured_profile_qa where state='running' and lease_until<now())),
 'narrative_candidates', (select coalesce(jsonb_agg(jsonb_build_object('source_qid',source_qid,'lang',lang,'state',candidate->>'state','validated',candidate->'validated','publication_authorized',publication_authorized)),'[]'::jsonb) from public.smart_catalog_narrative_candidates_qa),
 'atomic_weekly_schedule',(select coalesce(jsonb_agg(to_jsonb(v)),'[]'::jsonb) from schedule_completion v),
 'route_card_preview',jsonb_build_object(
 'weekly_candidates',(select count(*) from public.smart_catalog_route_card_preview_qa where planning_window->>'state' in ('single_source_draft_window','matching_draft_window','conservative_draft_window')),
 'duration_fit_drafts',(select count(*) from public.smart_catalog_route_card_preview_qa where draft_slot->>'state'='estimated_duration_fits_draft_window'),
 'date_recheck_required',(select count(*) from public.smart_catalog_route_card_preview_qa where draft_slot->'dateSpecificRecheckRequired'='true'::jsonb),
 'automatic_placement_allowed',(select count(*) from public.smart_catalog_route_card_preview_qa where automatic_placement_allowed),
 'publication_authorized',(select count(*) from public.smart_catalog_route_card_preview_qa where publication_authorized),
 'states',(select coalesce(jsonb_agg(jsonb_build_object('source_qid',source_qid,'day',day,'window_state',planning_window->>'state','slot_state',draft_slot->>'state','card_gate',card_gate) order by source_qid,ord),'[]'::jsonb) from public.smart_catalog_route_card_preview_qa)),
 'staged_readiness',(select coalesce(jsonb_agg(to_jsonb(v)),'[]'::jsonb) from public.smart_catalog_staged_readiness_qa v),
 'global_mobility',jsonb_build_object(
   'cities_assessed',(select count(*) from public.smart_catalog_cities where status='review' and payload->'mobilitySummary'->>'version'='1'),
   'coordinate_candidates',(select coalesce(sum((payload->'mobilitySummary'->>'coordinateCandidates')::integer),0) from public.smart_catalog_cities where status='review' and payload->'mobilitySummary'->>'version'='1' and payload->'mobilitySummary'->>'coordinateCandidates' ~ '^[0-9]+$'),
   'service_candidates',(select count(*) from public.smart_catalog_cities c cross join lateral jsonb_array_elements(case when jsonb_typeof(c.payload->'serviceCandidates')='array' then c.payload->'serviceCandidates' else '[]'::jsonb end) s where c.status='review'),
   'service_capabilities',(select coalesce(jsonb_object_agg(cap,n),'{}'::jsonb) from (select cap,count(*) n from public.smart_catalog_cities c cross join lateral jsonb_array_elements(case when jsonb_typeof(c.payload->'serviceCandidates')='array' then c.payload->'serviceCandidates' else '[]'::jsonb end) s cross join lateral jsonb_array_elements_text(case when jsonb_typeof(s->'capabilities')='array' then s->'capabilities' else '[]'::jsonb end) cap where c.status='review' group by cap) x),
   'service_publication_authorized',(select count(*) from public.smart_catalog_cities c cross join lateral jsonb_array_elements(case when jsonb_typeof(c.payload->'serviceCandidates')='array' then c.payload->'serviceCandidates' else '[]'::jsonb end) s where c.status='review' and s->'publicationAuthorized'='true'::jsonb),
   'historical_coordinate_backfilled',(select count(*) from public.smart_catalog_cities where status='review' and payload->'mobilitySummary'->>'mode'='historical_stored_evidence'),
   'targeted_service_discovery_pending',(select count(*) from public.smart_catalog_cities where status='review' and payload->'mobilitySummary'->>'serviceDiscoveryState'='targeted_discovery_pending'),
   'natural_research_assessed',(select count(*) from public.smart_catalog_cities where status='review' and payload->'mobilitySummary'->>'version'='1' and coalesce(payload->'mobilitySummary'->>'mode','natural_research')='natural_research'),
   'backfill_pending',(select count(*) from public.smart_catalog_cities where status='review' and coalesce(payload->'mobilitySummary'->>'version','')<>'1')),
 'database_bytes',pg_database_size(current_database()),
 'alerts',jsonb_build_object(
  'refill_queue',(select eligible<300 from queue_coverage),
  'below_operating_target',(select eligible<450 from queue_coverage),
  'missing_or_disabled_cron',(select count(*) from jobs where expected_schedule is not null and active)<6,
  'cron_unexpected_job',exists(select 1 from jobs where expected_schedule is null),
  'cron_schedule_mismatch',exists(select 1 from jobs where expected_schedule is not null and schedule is distinct from expected_schedule),
  'cron_dispatch_stale',exists(select 1 from jobs where max_age is not null and (last_dispatch_success is null or last_dispatch_success<now()-max_age)),
  'projection_duplicate_cards',(select duplicates>0 from projection),
  'photos_not_reaching_projection',(select cards>0 and cards_with_photo=0 from projection),
  'photo_review_backlog',(select coalesce((select n from photo_counts where status='quality_review'),0)>coalesce((select n from photo_counts where status='ready'),0)),
  'cron_dispatch_failures',(select coalesce(sum(failed_dispatches_24h),0) from jobs)>0,
  'city_claim_stale',coalesce((select budget_day=(now() at time zone 'UTC')::date and attempts_today<effective_city_daily_limit and (last_city_claim_at is null or last_city_claim_at<now()-interval '60 minutes') from control),false),
  'photo_research_no_pending_jobs',not exists(select 1 from public.smart_catalog_photo_queue where status='pending' and attempts<3),
  'photo_preparation_no_ready_work',not exists(select 1 from public.smart_catalog_photo_queue q left join public.smart_catalog_photo_prepared p using(city_id,item_id) where q.status='ready' and p.state is distinct from 'prepared'),
  'photo_storage_over_internal_64MiB',(select bytes>=64*1024*1024 from storage_usage),
  'photo_storage_over_configured_limit',coalesce((select bytes>=max_storage_bytes from storage_usage cross join public.smart_catalog_photo_prepare_control where id),false))
) audit;
