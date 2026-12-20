-- QA project only. No request when idle or at the daily cap.
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('itbmo-smart-catalog-qa-v2','*/5 * * * *',$job$
select net.http_post(
  url:='https://gpfoqnnznncqisunmrlc.supabase.co/functions/v1/smart-catalog-worker',
  headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||(select decrypted_secret from vault.decrypted_secrets where name='itbmo_smart_catalog_qa_worker_v2')),
  body:='{}'::jsonb,timeout_milliseconds:=140000)
where exists(select 1 from public.smart_catalog_worker_control where id=true and (budget_day<>(now() at time zone 'UTC')::date or attempts_today<30))
and exists(select 1 from public.smart_catalog_cities where
  (status='queued' and attempt_count<3 and coalesce(retry_after,now())<=now())
  or (status='researching' and coalesce(lease_until,updated_at+interval '5 minutes')<=now()))
and not exists(select 1 from public.smart_catalog_cities where status='researching' and coalesce(lease_until,updated_at+interval '5 minutes')>now());
$job$);
