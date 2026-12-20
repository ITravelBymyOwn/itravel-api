-- Per-reply single AI claim/answer; no automated communication.
alter table public.outreach_astra_supervised_replies add column reply_id uuid not null default gen_random_uuid() unique;
create table public.outreach_astra_reply_analysis_claims (
 reply_id uuid primary key references public.outreach_astra_supervised_replies(reply_id),
 actor uuid not null references public.profiles(id),
 created_at timestamptz not null default now()
);
create table public.outreach_astra_reply_analysis_results (
 reply_id uuid primary key references public.outreach_astra_reply_analysis_claims(reply_id),
 state text not null check(state in ('complete','uncertain','blocked')),
 analysis jsonb,
 created_at timestamptz not null default now(),
 check((state='complete' and jsonb_typeof(analysis)='object') or (state<>'complete' and analysis is null))
);
alter table public.outreach_astra_reply_analysis_claims enable row level security;
alter table public.outreach_astra_reply_analysis_results enable row level security;
revoke all on public.outreach_astra_reply_analysis_claims,public.outreach_astra_reply_analysis_results from public,anon,authenticated,service_role;
grant select,insert on public.outreach_astra_reply_analysis_claims,public.outreach_astra_reply_analysis_results to service_role;
create function public.itbmo_astra_reply_analysis_claim(p_actor uuid,p_reply uuid,p_plan uuid,p_index integer,p_locale text,p_version integer)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare msg text; won uuid;
begin
 if public.itbmo_accounting_admin(p_actor) is distinct from true then return jsonb_build_object('status','forbidden');end if;
 select r.body into msg from public.outreach_astra_supervised_replies r
 join public.outreach_astra_supervised_dispatch d on d.id=r.dispatch_id
 join public.outreach_astra_dispatch_results x on x.dispatch_id=d.id and x.state='accepted'
 where r.reply_id=p_reply and d.plan_id=p_plan and d.candidate_index=p_index and d.locale=p_locale and d.version=p_version;
 if not found then return jsonb_build_object('status','missing');end if;
 insert into public.outreach_astra_reply_analysis_claims(reply_id,actor) values(p_reply,p_actor) on conflict do nothing returning reply_id into won;
 if won is null then return jsonb_build_object('status','already_claimed');end if;
 return jsonb_build_object('status','claimed','body',msg);
end $$;
revoke all on function public.itbmo_astra_reply_analysis_claim(uuid,uuid,uuid,integer,text,integer) from public,anon,authenticated,service_role;
grant execute on function public.itbmo_astra_reply_analysis_claim(uuid,uuid,uuid,integer,text,integer) to service_role;
