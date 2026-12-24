-- QA only. At most one current staging profile attempt per UTC day.
-- Claim uses lease, freshness and registry; no remote source request on no_work.
select cron.schedule('itbmo-smart-catalog-structured-profile-qa','23 4 * * *',$job$
select net.http_post(
 url:='https://gpfoqnnznncqisunmrlc.supabase.co/functions/v1/smart-catalog-structured-profile',
 headers:=jsonb_build_object('Authorization','Bearer '||(select decrypted_secret from vault.decrypted_secrets where name='itbmo_smart_catalog_qa_worker_v2'),'Content-Type','application/json'),
 body:='{}'::jsonb,timeout_milliseconds:=60000)
$job$);