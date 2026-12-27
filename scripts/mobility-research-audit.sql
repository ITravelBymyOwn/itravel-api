-- QA read-only mobility audit for the daily operator/dot review.
select task_kind,status,count(*) as tasks,min(created_at) as oldest
from public.mobility_research_queue where active group by task_kind,status order by task_kind,status;
select provider,enabled,daily_requests_limit,daily_elements_limit,minute_requests_limit,requests_today,elements_today,last_reserved_at
from public.mobility_provider_quota;
select count(*) filter(where status='verified_public' and valid_until>now()) as fresh_public_anchors,
 count(*) filter(where status='verified_public' and valid_until<=now()) as stale_public_anchors
from public.mobility_public_anchor;
select count(*) filter(where status='source_supported' and valid_until>now()) as fresh_date_access,
 count(*) filter(where status='source_supported' and valid_until<=now()) as stale_date_access
from public.mobility_date_access;
select jobname,schedule,active from cron.job where jobname in ('itbmo-mobility-research-queue-qa','itbmo-smart-catalog-qa-v2');
select status,start_time,end_time,return_message from cron.job_run_details
where jobid=(select jobid from cron.job where jobname='itbmo-mobility-research-queue-qa')
order by start_time desc limit 10;

select stop_id,state,evidence->>'reason' reason,checked_at,valid_until
from public.mobility_source_observation order by checked_at desc limit 30;
select jobname,schedule,active from cron.job where jobname='itbmo-mobility-source-pilot-qa';
select status,start_time,end_time,return_message from cron.job_run_details
where jobid=(select jobid from cron.job where jobname='itbmo-mobility-source-pilot-qa')
order by start_time desc limit 10;

-- Observations are candidates only; never count a mention as an approved stop.
select city_id,excursion_id,stop_id,state,
 case when jsonb_typeof(evidence->'fields'->'routeDefinitionCandidate'->'sourceMentions')='array'
 then jsonb_array_length(evidence->'fields'->'routeDefinitionCandidate'->'sourceMentions') else 0 end as source_mentions,
 evidence->'fields'->'routeDefinitionCandidate'->>'orderState' article_order_state,
 evidence->'fields'->'placeCoordinatesCandidate'->>'sourceFormat' coordinate_format,
 evidence->'fields'->>'coordinateConflict' coordinate_conflict,
 evidence->>'publicationAuthorized' publication_authorized
from public.mobility_source_observation
where state='candidate' or evidence->'fields' ? 'coordinateConflict'
order by checked_at desc limit 50;
