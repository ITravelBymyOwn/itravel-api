-- ITBMO catalog release manifest v1. Read-only; no user, payment or secret rows.
-- Execute independently in each authorized database. Compare the snapshot's
-- content digests before activating the target worker. Run off peak.
with city_content as (
 select id,status,country_code,
   encode(sha256(convert_to(jsonb_build_array(
     id,country_code,city_name,seed_qid,status,payload,research_evidence
   )::text,'UTF8')),'hex') as digest
 from public.smart_catalog_cities
), city_stats as (
 select status,count(*) as cities,
   encode(sha256(convert_to(string_agg(digest,'' order by id),'UTF8')),'hex') as sha256
 from city_content group by status
), card_stats as (
 select count(*) as cards,count(distinct source_qid) as distinct_places,
   count(distinct city_id) as cities,
   count(*)-count(distinct (city_id,source_qid)) as duplicates,
   count(*) filter(where card->>'status' is distinct from 'provisional') as invalid_status,
   encode(sha256(convert_to(coalesce(string_agg(
     encode(sha256(convert_to(jsonb_build_array(city_id,source_qid,card)::text,'UTF8')),'hex'),
     '' order by city_id,source_qid),''),'UTF8')),'hex') as sha256
 from public.smart_catalog_progressive_cards_v1
), expected_jobs(name,qa_schedule) as (values
 ('discovery','*/5 * * * *'),
 ('languages','12,42 * * * *'),
 ('operational','8,38 * * * *'),
 ('photo_preparation','2,17,32,47 * * * *'),
 ('official_sources','23 3 * * *'),
 ('structured_profile','23 4 * * *')
), job_inventory as (
 select case j.jobname
   when 'itbmo-smart-catalog-qa-v2' then 'discovery'
   when 'itbmo-smart-catalog-language-qa' then 'languages'
   when 'itbmo-smart-catalog-operational-qa' then 'operational'
   when 'itbmo-smart-catalog-photo-prepare-qa' then 'photo_preparation'
   when 'itbmo-smart-catalog-official-source-qa' then 'official_sources'
   when 'itbmo-smart-catalog-structured-profile-qa' then 'structured_profile'
   when 'itbmo-smart-catalog-prod-v2' then 'discovery'
   when 'itbmo-smart-catalog-language-prod' then 'languages'
   when 'itbmo-smart-catalog-operational-prod' then 'operational'
   when 'itbmo-smart-catalog-photo-prepare-prod' then 'photo_preparation'
   when 'itbmo-smart-catalog-official-source-prod' then 'official_sources'
   when 'itbmo-smart-catalog-structured-profile-prod' then 'structured_profile'
 end name,j.jobname,j.schedule,j.active,r.status last_result,r.start_time last_start
 from cron.job j
 left join lateral (select status,start_time from cron.job_run_details
    where jobid=j.jobid order by start_time desc limit 1) r on true
 where j.jobname like 'itbmo-smart-catalog-%'
)
select jsonb_build_object(
 'generated_at',now(),
 'city_snapshot',(select jsonb_agg(to_jsonb(s) order by status) from city_stats s),
 'progressive_cards',(select to_jsonb(s) from card_stats s),
 'language_registry',(select to_jsonb(catalog_languages) from public.smart_catalog_worker_control where id),
 'access',jsonb_build_object(
   'anonymous_read',has_table_privilege('anon','public.smart_catalog_progressive_cards_v1','select'),
   'authenticated_read',has_table_privilege('authenticated','public.smart_catalog_progressive_cards_v1','select'),
   'server_read',has_table_privilege('service_role','public.smart_catalog_progressive_cards_v1','select'),
   'security_invoker',coalesce((select reloptions @> array['security_invoker=true']
        from pg_class where oid='public.smart_catalog_progressive_cards_v1'::regclass),false)),
 'jobs',(select jsonb_agg(jsonb_build_object('name',e.name,'reference_schedule',e.qa_schedule,
     'configured',coalesce((select jsonb_agg(to_jsonb(j) - 'name' order by j.jobname)
         from job_inventory j where j.name=e.name),'[]'::jsonb)) order by e.name)
     from expected_jobs e),
 'photo_preparation',(select jsonb_build_object('enabled',enabled,'daily_limit',max_attempts_day,
   'max_storage_bytes',max_storage_bytes) from public.smart_catalog_photo_prepare_control where id)
) as manifest;
