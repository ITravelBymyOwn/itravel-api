-- ITBMO QA only. Fix absent historical language ledger; preserve job schedule,
-- authorization, retry conditions and single-city limit. Never run in production.
do $fix$
declare
  j record;
  old_expr constant text := $old$coalesce(c.payload->'requestedLanguages','["es","en","de","fr","pt","it"]'::jsonb)$old$;
  new_expr constant text := $new$coalesce(nullif(c.payload->'requestedLanguages','null'::jsonb),'[]'::jsonb)$new$;
begin
  select jobid, command, schedule, active into strict j
  from cron.job where jobname='itbmo-smart-catalog-language-qa';
  if position('gpfoqnnznncqisunmrlc.supabase.co/functions/v1/smart-catalog-worker' in j.command)=0
     or j.schedule <> '12,42 * * * *' or not j.active then
    raise exception 'Unexpected QA language job configuration';
  end if;
  if position(new_expr in j.command)>0 and position(old_expr in j.command)=0 then
    return;
  end if;
  if length(j.command)-length(replace(j.command,old_expr,''))<>length(old_expr) then
    raise exception 'Expected exactly one legacy language fallback';
  end if;
  perform cron.alter_job(job_id := j.jobid, command := replace(j.command,old_expr,new_expr));
end
$fix$;
