-- QA pilot migration. Preserve prior implementation and fail closed if it changed.
do $guard$
begin
 if not exists(select 1 from cron.job where jobname='itbmo-smart-catalog-qa-v2' and active and schedule='*/5 * * * *') then raise exception 'QA dispatcher absent'; end if;
 if position('cfg.attempts_today>=96' in pg_get_functiondef('public.smart_catalog_claim_v2(text)'::regprocedure))=0 then raise exception 'Claim implementation changed; review required'; end if;
end $guard$;
-- QA-only. Pilot defaults OFF; city cap and pacing revert automatically at expiry.
-- Do not apply to production; the QA dispatcher is intentionally a required precondition.
alter table public.smart_catalog_worker_control add column city_speed_pilot_until timestamptz;
alter table public.smart_catalog_worker_control drop constraint smart_catalog_worker_control_attempts_today_check,
 add constraint smart_catalog_worker_control_attempts_today_check check (attempts_today between 0 and 144);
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
  if cfg.attempts_today>=(case when cfg.city_speed_pilot_until>now() then 144 else 96 end) then return jsonb_build_object('status','daily_limit'); end if;
  if cfg.last_city_claim_at is not null and cfg.last_city_claim_at>now()-(case when cfg.city_speed_pilot_until>now() then interval '9 minutes' else interval '14 minutes' end) then return jsonb_build_object('status','pace_wait'); end if;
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

do $pilot$
declare j record; cmd text;
begin
 select jobid, command into strict j from cron.job where jobname='itbmo-smart-catalog-qa-v2' and active and schedule='*/5 * * * *';
 if length(j.command)-length(replace(j.command,'or attempts_today<96','')) <> length('or attempts_today<96')
 or length(j.command)-length(replace(j.command,'last_city_claim_at<=now()-interval ''14 minutes''','')) <> length('last_city_claim_at<=now()-interval ''14 minutes''') then
  raise exception 'Unexpected QA dispatcher; no changes permitted';
 end if;
 cmd := replace(replace(j.command,'or attempts_today<96','or attempts_today<(case when city_speed_pilot_until>now() then 144 else 96 end)'),
 'last_city_claim_at<=now()-interval ''14 minutes''','last_city_claim_at<=now()-(case when city_speed_pilot_until>now() then interval ''9 minutes'' else interval ''14 minutes'' end)');
 perform cron.alter_job(j.jobid, command := cmd);
end $pilot$;
-- Start and stop through explicit QA-only control update, not a migration default.
-- Stop immediately: update public.smart_catalog_worker_control set city_speed_pilot_until=null where id=true;
