-- QA ONLY. Reuse the configured official-source worker authentication at the
-- database, without reading or committing its secret. Do not execute in production.
do $$
declare cmd text; pilot text;
begin
 select command into strict cmd from cron.job where jobname='itbmo-smart-catalog-official-source-qa' and active;
 pilot:=replace(cmd,'https://gpfoqnnznncqisunmrlc.supabase.co/functions/v1/smart-catalog-official-source','https://gpfoqnnznncqisunmrlc.supabase.co/functions/v1/mobility-source-pilot');
 if pilot=cmd or position('net.http_post' in pilot)=0 then raise exception 'unexpected existing scheduler'; end if;
 perform cron.schedule('itbmo-mobility-source-pilot-qa','29 * * * *',pilot);
end $$;
