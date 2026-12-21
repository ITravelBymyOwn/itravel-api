alter table public.smart_catalog_worker_control add column if not exists last_city_claim_at timestamptz, add column if not exists last_photo_claim_at timestamptz;
CREATE OR REPLACE FUNCTION public.smart_catalog_claim_v2(p_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare cfg public.smart_catalog_worker_control%rowtype; j public.smart_catalog_cities%rowtype;
today date := (now() at time zone 'UTC')::date;
begin
  if p_token is null or length(p_token)<>72 then return jsonb_build_object('status','unauthorized'); end if;
  select * into cfg from public.smart_catalog_worker_control where id=true for update;
  if not found or cfg.token_hash<>encode(sha256(convert_to(p_token,'UTF8')),'hex') then
    return jsonb_build_object('status','unauthorized');
  end if;
  if cfg.budget_day<>today then
    update public.smart_catalog_worker_control set budget_day=today,attempts_today=0 where id=true;
    cfg.attempts_today:=0;
  end if;
  update public.smart_catalog_cities set status='failed',lease_id=null,lease_until=null,retry_after=null,
    payload=jsonb_build_object('status','failed','reason','retry_limit'),updated_at=now()
  where status='researching' and coalesce(lease_until,updated_at+interval '5 minutes')<=now() and attempt_count>=3;
  if cfg.attempts_today>=96 then return jsonb_build_object('status','daily_limit'); end if;
  if cfg.last_city_claim_at is not null and cfg.last_city_claim_at>now()-interval '14 minutes' then return jsonb_build_object('status','pace_wait'); end if;
  if exists(select 1 from public.smart_catalog_cities where status='researching' and coalesce(lease_until,updated_at+interval '5 minutes')>now()) then
    return jsonb_build_object('status','busy');
  end if;
  select * into j from public.smart_catalog_cities
  where attempt_count<3 and ((status='queued' and coalesce(retry_after,now())<=now()) or
    (status='researching' and coalesce(lease_until,updated_at+interval '5 minutes')<=now()))
  order by priority,created_at,id limit 1 for update skip locked;
  if not found then return jsonb_build_object('status','idle'); end if;
  update public.smart_catalog_cities set status='researching',attempt_count=attempt_count+1,
    lease_id=gen_random_uuid(),lease_until=now()+interval '5 minutes',retry_after=null,updated_at=now()
  where id=j.id returning * into j;
  update public.smart_catalog_worker_control set attempts_today=attempts_today+1,last_city_claim_at=now() where id=true;
  return jsonb_build_object('status','claimed','job',jsonb_build_object('id',j.id,'city_name',j.city_name,'country_code',j.country_code,'lease_id',j.lease_id));
end $function$
;
CREATE OR REPLACE FUNCTION public.smart_catalog_photo_claim_v3(p_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare cfg public.smart_catalog_worker_control%rowtype; j public.smart_catalog_photo_queue%rowtype; c public.smart_catalog_cities%rowtype; today date := (now() at time zone 'UTC')::date;
begin
 if p_token is null or length(p_token)<>72 then return jsonb_build_object('status','unauthorized'); end if;
 select * into cfg from public.smart_catalog_worker_control where id=true for update;
 if not found or cfg.token_hash<>encode(sha256(convert_to(p_token,'UTF8')),'hex') then return jsonb_build_object('status','unauthorized'); end if;
 if cfg.photo_budget_day<>today then update public.smart_catalog_worker_control set photo_budget_day=today,photo_attempts_today=0 where id=true; cfg.photo_attempts_today:=0; end if;
 update public.smart_catalog_photo_queue set status='unavailable',lease_id=null,lease_until=null,retry_after=null,updated_at=now() where status='pending' and attempts>=3 and coalesce(lease_until,now())<=now();
 if cfg.photo_attempts_today>=96 then return jsonb_build_object('status','daily_limit'); end if;
 if cfg.last_photo_claim_at is not null and cfg.last_photo_claim_at>now()-interval '14 minutes' then return jsonb_build_object('status','pace_wait'); end if;
 if exists(select 1 from public.smart_catalog_photo_queue where status='pending' and lease_until>now()) then return jsonb_build_object('status','busy'); end if;
 select * into j from public.smart_catalog_photo_queue where status='pending' and attempts<3 and coalesce(lease_until,now())<=now() and coalesce(retry_after,now())<=now() order by attempts,updated_at,city_id,item_id limit 1 for update skip locked;
 if not found then return jsonb_build_object('status','idle'); end if;
 select * into c from public.smart_catalog_cities where id=j.city_id;
 update public.smart_catalog_photo_queue set attempts=attempts+1,lease_id=gen_random_uuid(),lease_until=now()+interval '5 minutes',retry_after=null,updated_at=now() where city_id=j.city_id and item_id=j.item_id returning * into j;
 update public.smart_catalog_worker_control set photo_attempts_today=photo_attempts_today+1,last_photo_claim_at=now() where id=true;
 return jsonb_build_object('status','claimed','job',jsonb_build_object('city_id',j.city_id,'item_id',j.item_id,'subject',j.subject,'city_name',c.city_name,'country_code',c.country_code,'lease_id',j.lease_id));
end $function$
;
do $$
declare j record; revised text;
begin
 select jobid,command into j from cron.job where jobname='itbmo-smart-catalog-qa-v2' and active;
 if not found then raise exception 'QA catalog schedule not found'; end if;
 if position('last_city_claim_at' in j.command)>0 then return; end if;
 if position('attempts_today<30' in j.command)=0 or position('photo_attempts_today<30' in j.command)=0 or position('smart-catalog-worker' in j.command)=0 then raise exception 'Unexpected QA scheduler'; end if;
 revised:=replace(j.command,'photo_attempts_today<30))','photo_attempts_today<96) and (last_photo_claim_at is null or last_photo_claim_at<=now()-interval ''14 minutes''))');
 revised:=replace(revised,'attempts_today<30))','attempts_today<96) and (last_city_claim_at is null or last_city_claim_at<=now()-interval ''14 minutes''))');
 if position('last_city_claim_at' in revised)=0 or position('last_photo_claim_at' in revised)=0 then raise exception 'Failed to update both QA intervals'; end if;
 perform cron.alter_job(job_id:=j.jobid,command:=revised);
end $$;