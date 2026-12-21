do $$
declare j record; marker text := E'\nwhere exists'; pos integer; head text; condition text; revised text;
begin
 select jobid,command into j from cron.job where jobname='itbmo-smart-catalog-qa-v2' and active;
 if not found then raise exception 'QA catalog schedule not found'; end if;
 if position('smart_catalog_photo_queue' in j.command)>0 then return; end if;
 pos:=position(marker in j.command);
 if pos<1 or position('net.http_post' in j.command)=0 or position('smart-catalog-worker' in j.command)=0 or position('vault.decrypted_secrets' in j.command)=0 then raise exception 'Unexpected QA scheduler command'; end if;
 head:=substring(j.command from 1 for pos-1);
 condition:=trim(trailing ';' from rtrim(substring(j.command from pos+length(E'\nwhere ')),E'\n\r\t '));
 revised:=head||E'\nwhere ('||condition||') or ('||
 $photo$exists(select 1 from public.smart_catalog_worker_control where id=true and (photo_budget_day<>(now() at time zone 'UTC')::date or photo_attempts_today<30))
 and exists(select 1 from public.smart_catalog_photo_queue where status='pending' and attempts<3 and coalesce(lease_until,now())<=now() and coalesce(retry_after,now())<=now())
 and not exists(select 1 from public.smart_catalog_photo_queue where status='pending' and lease_until>now())$photo$||');';
 perform cron.alter_job(job_id:=j.jobid,command:=revised);
end $$;