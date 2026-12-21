-- QA-only bounded backfill; new records already carry operational evidence.
select cron.schedule('itbmo-smart-catalog-operational-qa','8,38 * * * *',$job$
 select net.http_post(
  url:='https://gpfoqnnznncqisunmrlc.supabase.co/functions/v1/smart-catalog-worker?mode=enrich_operational&city='||c.id,
  headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||s.decrypted_secret),
  body:='{}'::jsonb,timeout_milliseconds:=60000)
 from (select id from public.smart_catalog_cities
  where status='review' and id ~ '^[A-Za-z0-9-]{1,120}$'
   and payload->>'status'='review' and not (payload ? 'approvedAt' or payload ? 'reviewedAt')
   and jsonb_typeof(payload->'candidates')='array'
   and (not (payload ? 'operationalBackfill') and not (payload ? 'operationalSummary')
     or payload->'operationalBackfill'->>'state' in ('running','retry')
      and coalesce((payload->'operationalBackfill'->>'attempts')::int,0)<3
      and (payload->'operationalBackfill'->>'nextAttemptAt')::timestamptz <= now())
  order by updated_at,id limit 1) c
 cross join (select decrypted_secret from vault.decrypted_secrets where name='itbmo_smart_catalog_qa_worker_v2' limit 1) s;
$job$);