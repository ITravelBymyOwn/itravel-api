-- Preview-only synthetic response exercises; no mail, prospect, sales or campaign records.
create table public.outreach_astra_reply_lab (
 case_id text primary key check(case_id in ('es','en','de','fr','pt-BR','it')),
 state text not null check(state in ('running','blocked','uncertain','complete')),
 result jsonb,
 actor uuid not null references public.profiles(id) on delete restrict,
 started_at timestamptz not null default now(),
 finished_at timestamptz,
 check((state='complete' and result is not null and jsonb_typeof(result)='object') or (state<>'complete' and result is null))
);
alter table public.outreach_astra_reply_lab enable row level security;
revoke all on public.outreach_astra_reply_lab from public,anon,authenticated,service_role;
grant select,insert,update(state,result,actor,started_at,finished_at) on public.outreach_astra_reply_lab to service_role;
create index outreach_astra_reply_lab_actor_idx on public.outreach_astra_reply_lab(actor);
create function public.itbmo_astra_reply_lab(p_actor uuid,p_event text,p_case text,p_result jsonb,p_state text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare r public.outreach_astra_reply_lab%rowtype;
begin
 if not public.itbmo_accounting_admin(p_actor) then return jsonb_build_object('status','forbidden');end if;
 if p_event='read' then return jsonb_build_object('status','ok','rows',coalesce((select jsonb_agg(to_jsonb(x) order by case_id) from public.outreach_astra_reply_lab x),'[]'::jsonb));end if;
 if p_case is null or p_case not in ('es','en','de','fr','pt-BR','it') then return jsonb_build_object('status','invalid');end if;
 perform pg_advisory_xact_lock(hashtextextended('astra_reply_lab:'||p_case,0));
 select * into r from public.outreach_astra_reply_lab where case_id=p_case for update;
 if p_event='claim' then
  if found and r.state<>'blocked' then return jsonb_build_object('status','already_processed');end if;
  insert into public.outreach_astra_reply_lab(case_id,state,actor) values(p_case,'running',p_actor)
  on conflict(case_id) do update set state='running',actor=p_actor,started_at=now(),finished_at=null,result=null;
  return jsonb_build_object('status','claimed');
 elsif p_event='finish' then
  if not found or r.state<>'running' or r.actor<>p_actor then return jsonb_build_object('status','conflict');end if;
  if p_state is null or p_state not in ('complete','blocked','uncertain') or (p_state='complete' and (p_result is null or jsonb_typeof(p_result)<>'object' or length(p_result::text)>5000 or coalesce(p_result->>'intent','') not in ('interested','question','negotiation','declined','unsubscribe','unclear'))) or (p_state<>'complete' and p_result is not null) then return jsonb_build_object('status','invalid');end if;
  update public.outreach_astra_reply_lab set state=p_state,result=p_result,finished_at=now() where case_id=p_case;
  return jsonb_build_object('status','ok');
 end if;
 return jsonb_build_object('status','invalid');
end; $$;
revoke all on function public.itbmo_astra_reply_lab(uuid,text,text,jsonb,text) from public,anon,authenticated,service_role;
grant execute on function public.itbmo_astra_reply_lab(uuid,text,text,jsonb,text) to service_role;
