-- Distinguish provider-confirmed token usage from outstanding reservations.
CREATE OR REPLACE FUNCTION public.itbmo_outreach_ai_budget(p_actor uuid, p_action text, p_limit integer, p_purpose text DEFAULT NULL::text, p_tokens integer DEFAULT NULL::integer, p_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
 month_date date := date_trunc('month',now() at time zone 'America/Costa_Rica')::date;
 tally bigint;
 consumed bigint;
 pending bigint;
 settlement_period date;
 key_id uuid;
begin
 if not public.itbmo_accounting_admin(p_actor) then return jsonb_build_object('status','forbidden'); end if;
 if p_action='settle' then
   if p_tokens is null or p_tokens not between 0 and 100000 then return jsonb_build_object('status','invalid'); end if;
   select period into settlement_period from public.outreach_ai_requests where id=p_id and actor=p_actor and used is null;
   if not found then return jsonb_build_object('status','conflict'); end if;
   perform pg_advisory_xact_lock(hashtextextended('itbmo-outreach-ai:'||settlement_period::text,0));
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
 select coalesce(sum(used),0),coalesce(sum(reserved) filter (where used is null),0)
   into consumed,pending from public.outreach_ai_requests where period=month_date;
 tally:=consumed+pending;
 if p_action='read' then
   return jsonb_build_object('status','ok','period',month_date,'used',tally,'consumed',consumed,
     'reserved',pending,'available',greatest(0,p_limit-tally),'limit',p_limit);
 end if;
 if tally+p_tokens>p_limit then return jsonb_build_object('status','limit','period',month_date,'used',tally,'limit',p_limit); end if;
 insert into public.outreach_ai_requests(actor,purpose,period,reserved) values(p_actor,p_purpose,month_date,p_tokens) returning id into key_id;
 return jsonb_build_object('status','reserved','id',key_id);
end;
$function$;
