-- QA-only dispatcher. One bounded source; only when the candidate and retry gates permit work.
-- Do not run in main or production. Secrets stay in Vault.
select cron.schedule('itbmo-smart-catalog-official-source-qa','23 3 * * *',$job$
select net.http_post(
 url:='https://gpfoqnnznncqisunmrlc.supabase.co/functions/v1/smart-catalog-official-source',
 headers:=jsonb_build_object('Authorization','Bearer '||(select decrypted_secret from vault.decrypted_secrets where name='itbmo_smart_catalog_qa_worker_v2'),'Content-Type','application/json'),
 body:='{}'::jsonb,timeout_milliseconds:=30000)
where exists(select 1 from public.smart_catalog_card_work_v1 where city_id='IT-florence' and card_id='q860816' and next_action='verify_official_source')
and not exists(select 1 from public.smart_catalog_official_source_observations where city_id='IT-florence' and card_id='q860816' and adapter='bargello_weekly_hours_v1' and (observed_day=(now() at time zone 'UTC')::date or (state='source_evidence' and valid_until>now())))
and (select count(*) from (select state from public.smart_catalog_official_source_observations where city_id='IT-florence' and card_id='q860816' and adapter='bargello_weekly_hours_v1' order by observed_day desc limit 3) last_three where state<>'source_evidence')<3;
$job$);
