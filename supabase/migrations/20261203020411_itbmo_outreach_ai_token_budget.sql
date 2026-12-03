create table public.outreach_ai_requests (
 id uuid primary key default gen_random_uuid(),
 actor uuid not null references public.profiles(id),
 purpose text not null check(purpose in ('affinity','draft')),
 period date not null,
 reserved integer not null check(reserved between 1 and 12000),
 used integer check(used between 0 and 100000),
 created_at timestamptz not null default now()
);
create index outreach_ai_requests_period_idx on public.outreach_ai_requests(period);
alter table public.outreach_ai_requests enable row level security;
revoke all on public.outreach_ai_requests from public,anon,authenticated,service_role;
grant select,insert,update on public.outreach_ai_requests to service_role;

create function public.itbmo_outreach_ai_budget(p_actor uuid,p_action text,p_limit integer,p_purpose text default null,
 p_tokens integer default null,p_id uuid default null)
returns jsonb language plpgsql set search_path to '' as $$
declare
 month_date date := date_trunc('month',now() at time zone 'America/Costa_Rica')::date;
 tally bigint;
 key_id uuid;
begin
 if not public.itbmo_accounting_admin(p_actor) then return jsonb_build_object('status','forbidden'); end if;
 if p_action='settle' then
   if p_tokens is null or p_tokens not between 0 and 100000 then return jsonb_build_object('status','invalid'); end if;
   update public.outreach_ai_requests set used=p_tokens where id=p_id and actor=p_actor and used is null returning id into key_id;
   return jsonb_build_object('status',case when found then 'saved' else 'conflict' end);
 end if;
 if p_action is null or p_action not in ('read','reserve') or p_limit is null or p_limit not between 0 and 10000000
   then return jsonb_build_object('status','invalid'); end if;
 if p_action='reserve' then
   if p_tokens is null or p_tokens not between 1 and 12000 or not coalesce(p_purpose in ('affinity','draft'),false)
      then return jsonb_build_object('status','invalid'); end if;
   perform pg_advisory_xact_lock(hashtextextended('itbmo-outreach-ai:'||month_date::text,0));
 end if;
 select coalesce(sum(coalesce(used,reserved)),0) into tally from public.outreach_ai_requests where period=month_date;
 if p_action='read' then return jsonb_build_object('status','ok','period',month_date,'used',tally,'limit',p_limit); end if;
 if tally+p_tokens>p_limit then return jsonb_build_object('status','limit','period',month_date,'used',tally,'limit',p_limit); end if;
 insert into public.outreach_ai_requests(actor,purpose,period,reserved) values(p_actor,p_purpose,month_date,p_tokens) returning id into key_id;
 return jsonb_build_object('status','reserved','id',key_id);
end;
$$;
revoke all on function public.itbmo_outreach_ai_budget(uuid,text,integer,text,integer,uuid) from public,anon,authenticated;
grant execute on function public.itbmo_outreach_ai_budget(uuid,text,integer,text,integer,uuid) to service_role;
