-- QA only; apply manually to gpfoqnnznncqisunmrlc, never production.
alter table public.smart_catalog_cities
  add column if not exists attempt_count int not null default 0,
  add column if not exists lease_id uuid,
  add column if not exists lease_until timestamptz,
  add column if not exists retry_after timestamptz;
create table public.smart_catalog_worker_control (
  id boolean primary key default true check(id),
  token_hash text not null,
  budget_day date not null default current_date,
  attempts_today int not null default 0 check(attempts_today between 0 and 30)
);
alter table public.smart_catalog_worker_control enable row level security;
revoke all on public.smart_catalog_worker_control from public, anon, authenticated;
grant select,update on public.smart_catalog_worker_control to service_role;
do $$
declare token text := gen_random_uuid()::text || gen_random_uuid()::text;
begin
  perform vault.create_secret(token,'itbmo_smart_catalog_qa_worker_v2');
  insert into public.smart_catalog_worker_control(id,token_hash)
  values(true,encode(sha256(convert_to(token,'UTF8')),'hex'));
end $$;
create function public.smart_catalog_claim_v2(p_token text) returns jsonb
language plpgsql security invoker set search_path='' as $$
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
  if cfg.attempts_today>=30 then return jsonb_build_object('status','daily_limit'); end if;
  if exists(select 1 from public.smart_catalog_cities where status='researching' and coalesce(lease_until,updated_at+interval '5 minutes')>now()) then
    return jsonb_build_object('status','busy');
  end if;
  select * into j from public.smart_catalog_cities
  where attempt_count<3 and ((status='queued' and coalesce(retry_after,now())<=now()) or
    (status='researching' and coalesce(lease_until,updated_at+interval '5 minutes')<=now()))
  order by created_at,id limit 1 for update skip locked;
  if not found then return jsonb_build_object('status','idle'); end if;
  update public.smart_catalog_cities set status='researching',attempt_count=attempt_count+1,
    lease_id=gen_random_uuid(),lease_until=now()+interval '5 minutes',retry_after=null,updated_at=now()
  where id=j.id returning * into j;
  update public.smart_catalog_worker_control set attempts_today=attempts_today+1 where id=true;
  return jsonb_build_object('status','claimed','job',jsonb_build_object('id',j.id,'city_name',j.city_name,'country_code',j.country_code,'lease_id',j.lease_id));
end $$;
create function public.smart_catalog_finish_v2(p_token text,p_id text,p_lease uuid,p_payload jsonb) returns text
language plpgsql security invoker set search_path='' as $$
declare j public.smart_catalog_cities%rowtype; next_status text;
begin
  if p_token is null or length(p_token)<>72 or not exists(select 1 from public.smart_catalog_worker_control
      where id=true and token_hash=encode(sha256(convert_to(p_token,'UTF8')),'hex')) then return 'unauthorized'; end if;
  if p_payload is null or jsonb_typeof(p_payload)<>'object' or length(p_payload::text)>1000000
      or coalesce(p_payload->>'status','') not in ('review','failed') then return 'invalid'; end if;
  select * into j from public.smart_catalog_cities where id=p_id and status='researching'
      and lease_id=p_lease and lease_until>now() for update;
  if not found then return 'stale'; end if;
  next_status:=case when p_payload->>'status'='review' then 'review' when j.attempt_count>=3 then 'failed' else 'queued' end;
  update public.smart_catalog_cities set status=next_status,payload=p_payload,lease_id=null,lease_until=null,
    retry_after=case when next_status='queued' then now()+make_interval(mins=>10*j.attempt_count) else null end,updated_at=now()
  where id=j.id;
  return next_status;
end $$;
revoke all on function public.smart_catalog_claim_v2(text) from public, anon, authenticated;
revoke all on function public.smart_catalog_finish_v2(text,text,uuid,jsonb) from public, anon, authenticated;
grant execute on function public.smart_catalog_claim_v2(text) to service_role;
grant execute on function public.smart_catalog_finish_v2(text,text,uuid,jsonb) to service_role;
