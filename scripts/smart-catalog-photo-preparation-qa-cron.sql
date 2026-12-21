-- QA ONLY: explicit operational activation, never part of production schema migration.
-- Fixed QA destination and existing secret by name; do not print the secret.
select cron.schedule('itbmo-smart-catalog-photo-prepare-qa','2,17,32,47 * * * *',$job$
 select net.http_post(
   url:='https://gpfoqnnznncqisunmrlc.supabase.co/functions/v1/smart-catalog-photo-prepare?mode=queue',
   headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||(select decrypted_secret from vault.decrypted_secrets where name='itbmo_smart_catalog_qa_worker_v2')),
   body:='{}'::jsonb,timeout_milliseconds:=40000)
 from public.smart_catalog_photo_prepare_control c
 where c.id and c.enabled and (c.lease_until is null or c.lease_until<=now())
 and (c.day_utc<>(now() at time zone 'UTC')::date or c.attempts_today<c.max_attempts_day)
 and (select coalesce(sum((metadata->>'size')::bigint),0) from storage.objects)+60000<=c.max_storage_bytes
 and exists(
   select 1 from public.smart_catalog_photo_queue q
   left join public.smart_catalog_photo_prepared a using(city_id,item_id)
   where q.status='ready' and q.evidence->>'status'='ready' and jsonb_typeof(q.evidence->'photo')='object'
   and (a.city_id is null or a.source_photo is distinct from q.evidence->'photo' or a.subject is distinct from q.subject
        or (a.state='failed' and a.attempts<3 and a.retry_after<=now())
        or (a.state='processing' and c.lease_until<=now()))
 );
$job$);
