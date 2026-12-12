-- Expand the existing QA budget to account for reply analysis.
alter table public.outreach_ai_requests
  drop constraint outreach_ai_requests_purpose_check,
  add constraint outreach_ai_requests_purpose_check
    check (purpose in ('affinity','draft','reply'));

CREATE OR REPLACE FUNCTION public.itbmo_outreach_ai_budget(p_actor uuid, p_action text, p_limit integer, p_purpose text DEFAULT NULL::text, p_tokens integer DEFAULT NULL::integer, p_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
   if p_tokens is null or p_tokens not between 1 and 12000 or not coalesce(p_purpose in ('affinity','draft','reply'),false)
      then return jsonb_build_object('status','invalid'); end if;
   perform pg_advisory_xact_lock(hashtextextended('itbmo-outreach-ai:'||month_date::text,0));
 end if;
 select coalesce(sum(coalesce(used,reserved)),0) into tally from public.outreach_ai_requests where period=month_date;
 if p_action='read' then return jsonb_build_object('status','ok','period',month_date,'used',tally,'limit',p_limit); end if;
 if tally+p_tokens>p_limit then return jsonb_build_object('status','limit','period',month_date,'used',tally,'limit',p_limit); end if;
 insert into public.outreach_ai_requests(actor,purpose,period,reserved) values(p_actor,p_purpose,month_date,p_tokens) returning id into key_id;
 return jsonb_build_object('status','reserved','id',key_id);
end;
$function$
;
