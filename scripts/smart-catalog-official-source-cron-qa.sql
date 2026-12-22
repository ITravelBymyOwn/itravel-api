-- QA-only dispatcher for the reviewed authority registry. One source per invocation.
-- Edge rechecks exact identity, freshness, daily reservation and retry limits.
-- A single daily invocation; no new source fetch on a no-work result.
select cron.schedule('itbmo-smart-catalog-official-source-qa','23 3 * * *',$job$
select net.http_post(
 url:='https://gpfoqnnznncqisunmrlc.supabase.co/functions/v1/smart-catalog-official-source',
 headers:=jsonb_build_object('Authorization','Bearer '||(select decrypted_secret from vault.decrypted_secrets where name='itbmo_smart_catalog_qa_worker_v2'),'Content-Type','application/json'),
 body:='{}'::jsonb,timeout_milliseconds:=60000)
$job$);
