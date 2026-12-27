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

-- Derived official-route worklist; candidate identity keys are separate from
-- canonical stop IDs. No public catalog mutation or implicit publication.
with latest as (
 select o.* from public.mobility_source_observation o
 where city_id='IS-reykjavik' and excursion_id='reykjanes' and stop_id='@circuit'
 and adapter='official_structured_v1' order by observed_day desc limit 1
), active as (
 select * from latest where state='candidate' and valid_until>now()
 and exists(select 1 from public.mobility_research_queue q where q.city_id=latest.city_id and q.excursion_id=latest.excursion_id and q.task_kind='corridor_definition' and q.stop_id='@circuit' and q.active and q.status in ('pending','in_review'))
 and source_url='https://www.visitreykjanes.is/en/travel-info/blogg/a-day-in-reykjanes-1'
 and evidence#>>'{fields,routeDefinitionCandidate,publicationAuthorized}'='false'
 and evidence#>>'{fields,routeDefinitionCandidate,automaticPlacementAllowed}'='false'
), mentions as (
 select a.city_id,a.excursion_id,m->>'label' label,m->>'sourceUrl' source_url,
 (m->>'articlePosition')::int article_position,substring(m->>'sourceUrl' from '/([a-z0-9-]+)$') slug
 from active a cross join lateral jsonb_array_elements(case when jsonb_typeof(a.evidence#>'{fields,routeDefinitionCandidate,sourceMentions}')='array' then a.evidence#>'{fields,routeDefinitionCandidate,sourceMentions}' else '[]'::jsonb end) m
 where m->>'identityReview'='pending' and m->>'articlePosition' ~ '^[0-9]{1,2}$'
 and m->>'sourceUrl' ~ '^https://www\.visitreykjanes\.is/en/[a-zA-Z0-9/-]+$'
), known(slug,stop_id) as (values ('the-lighthouse-on-gardskagi','gardskagi'),('brimketill','brimketill'),('gunnuhver','gunnuhver'),('reykjanes-lighthouse','reykjanesviti'),('bridge-between-continents','bridge-between-continents'),('kleifarvatn','kleifarvatn'),('seltun','seltun')),
classified as (
 select m.*,case when k.stop_id is not null then 'existing_stop_hint' when m.source_url ~ '^https://www\.visitreykjanes\.is/en/place/[a-z0-9-]{1,60}$' then 'pending_place_research' else 'area_or_unclassified_review' end kind,
 case when k.stop_id is not null then k.stop_id when m.source_url ~ '^https://www\.visitreykjanes\.is/en/place/[a-z0-9-]{1,60}$' then 'mention-'||m.slug end stop_id
 from mentions m left join known k on k.slug=m.slug and m.source_url ~ '^https://www\.visitreykjanes\.is/en/(place/|destinations/nature/scenic-nature/|moya/toy/index/place/)[a-z0-9-]+$'
)
select c.label,c.source_url,c.article_position,c.kind,c.stop_id,o.state latest_observation_state,o.checked_at,o.valid_until,o.evidence->>'reason' reason
from classified c left join lateral (select state,checked_at,valid_until,evidence from public.mobility_source_observation o where o.city_id=c.city_id and o.excursion_id=c.excursion_id and o.stop_id=c.stop_id and o.adapter='official_structured_v1' order by observed_day desc limit 1) o on true
order by c.article_position;


-- Service presence: most recent nonexpired evidence per binding, deduped by canonical stop and capability.
with latest as (
 select distinct on (city_id,excursion_id,stop_id,adapter) city_id,excursion_id,stop_id,source_url,state,checked_at,valid_until,evidence
 from public.mobility_source_observation where adapter='official_structured_v1'
 order by city_id,excursion_id,stop_id,adapter,observed_day desc
), candidates as (
 select l.city_id,l.excursion_id,l.source_url,l.checked_at,l.valid_until,c->>'relatedStopId' related_stop,c->>'capability' capability,c->>'sourceLocale' source_locale
 from latest l cross join lateral jsonb_array_elements(case when jsonb_typeof(l.evidence#>'{fields,routeServiceEvidenceCandidate,candidates}')='array' then l.evidence#>'{fields,routeServiceEvidenceCandidate,candidates}' else '[]'::jsonb end) c
 where l.state='candidate' and l.valid_until>now() and l.evidence->>'publicationAuthorized'='false'
 and l.evidence#>>'{fields,routeServiceEvidenceCandidate,publicationAuthorized}'='false'
 and c->>'automaticPlacementAllowed'='false' and c->>'presenceState'='official_mention_only'
)
select city_id,excursion_id,related_stop,capability,count(distinct source_url) evidence_sources,array_agg(distinct source_locale) source_locales,max(checked_at) last_checked,min(valid_until) earliest_expiry
from candidates group by city_id,excursion_id,related_stop,capability order by city_id,excursion_id,related_stop,capability;
