-- QA-only: one existing review city per dispatch, only when registry expands.
select cron.schedule('itbmo-smart-catalog-language-qa','12,42 * * * *',$job$
 select net.http_post(url:='https://gpfoqnnznncqisunmrlc.supabase.co/functions/v1/smart-catalog-worker?mode=refresh_languages&city='||c.id,
 headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||s.decrypted_secret),body:='{}'::jsonb,timeout_milliseconds:=60000)
 from (select c.id from public.smart_catalog_cities c cross join public.smart_catalog_worker_control ctrl
 where ctrl.id and c.status='review' and c.id ~ '^[A-Za-z0-9-]{1,120}$'
 and c.payload->>'status'='review' and not(c.payload ? 'approvedAt' or c.payload ? 'reviewedAt')
 and jsonb_typeof(c.payload->'candidates')='array'
 and not(to_jsonb(ctrl.catalog_languages) <@ coalesce(c.payload->'requestedLanguages','["es","en","de","fr","pt","it"]'::jsonb))
 and (c.payload->'languageBackfill'->>'signature' is distinct from array_to_string(ctrl.catalog_languages,',')
 or (c.payload->'languageBackfill'->>'state' in ('running','retry') and coalesce((c.payload->'languageBackfill'->>'attempts')::int,0)<3 and (c.payload->'languageBackfill'->>'nextAttemptAt')::timestamptz<=now()))
 order by c.updated_at,c.id limit 1) c
 cross join (select decrypted_secret from vault.decrypted_secrets where name='itbmo_smart_catalog_qa_worker_v2' limit 1) s;
$job$);