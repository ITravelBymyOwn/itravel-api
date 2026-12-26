-- Planner-side conservative duration preview. Never promotes a route or authorizes publication.
create or replace function public.smart_catalog_route_slot_preview_qa(p_window jsonb,p_duration jsonb)
returns jsonb language plpgsql immutable security invoker set search_path=''
as $$
declare
 common jsonb:=jsonb_build_object('automaticPlacementAllowed',false,'publicationAuthorized',false,'dateSpecificRecheckRequired',true);
 first_min integer; exit_min integer; entry_min integer; low_min integer; high_min integer; last_start integer;
begin
 if jsonb_typeof(p_window) is distinct from 'object' or coalesce(p_window->>'state','') not in ('single_source_draft_window','matching_draft_window','conservative_draft_window')
 then return common||jsonb_build_object('state','blocked_weekly_window'); end if;
 if jsonb_typeof(p_duration) is distinct from 'object' or p_duration->>'state' is distinct from 'estimate_only' or p_duration->>'method' is distinct from 'type_budget_default'
 or jsonb_typeof(p_duration->'minutes_range') is distinct from 'array' then return common||jsonb_build_object('state','duration_not_supported');end if;
 if jsonb_array_length(p_duration->'minutes_range')<>2 or jsonb_typeof(p_duration->'minutes_range'->0) is distinct from 'number'
 or jsonb_typeof(p_duration->'minutes_range'->1) is distinct from 'number'
 or coalesce(p_duration->'minutes_range'->>0,'') !~ '^[0-9]{1,4}$' or coalesce(p_duration->'minutes_range'->>1,'') !~ '^[0-9]{1,4}$'
 then return common||jsonb_build_object('state','invalid_duration_range');end if;
 low_min:=(p_duration->'minutes_range'->>0)::int;high_min:=(p_duration->'minutes_range'->>1)::int;
 if low_min<1 or high_min<low_min or high_min>1440 then return common||jsonb_build_object('state','invalid_duration_range');end if;
 if jsonb_typeof(p_window->'earliestStartMinute') is distinct from 'number' or jsonb_typeof(p_window->'latestExitMinute') is distinct from 'number'
 or coalesce(p_window->>'earliestStartMinute','') !~ '^[0-9]{1,4}$' or coalesce(p_window->>'latestExitMinute','') !~ '^[0-9]{1,4}$'
 then return common||jsonb_build_object('state','invalid_window'); end if;
 first_min:=(p_window->>'earliestStartMinute')::int;exit_min:=(p_window->>'latestExitMinute')::int;
 if first_min<0 or exit_min>1440 or first_min>=exit_min then return common||jsonb_build_object('state','invalid_window');end if;
 if p_window->'latestDocumentedEntryMinute' is not null and p_window->'latestDocumentedEntryMinute'<>'null'::jsonb then
  if jsonb_typeof(p_window->'latestDocumentedEntryMinute') is distinct from 'number' or coalesce(p_window->>'latestDocumentedEntryMinute','') !~ '^[0-9]{1,4}$'
  then return common||jsonb_build_object('state','invalid_window');end if;
  entry_min:=(p_window->>'latestDocumentedEntryMinute')::int;
  if entry_min<first_min or entry_min>exit_min then return common||jsonb_build_object('state','invalid_window');end if;
 end if;
 last_start:=least(exit_min-high_min,coalesce(entry_min,exit_min));
 if last_start<first_min then return common||jsonb_build_object('state','duration_does_not_fit');end if;
 return common||jsonb_build_object('state','estimated_duration_fits_draft_window','earliestStartMinute',first_min,'latestStartMinute',last_start,'reservedVisitMinutes',high_min,'durationEstimateRange',jsonb_build_array(low_min,high_min),'entryCutoffRecheckRequired',entry_min is null or p_window->'entryCutoffIncomplete' is distinct from 'false'::jsonb,'requiresTravelAndBufferCalculation',true);
end $$;
revoke all on function public.smart_catalog_route_slot_preview_qa(jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.smart_catalog_route_slot_preview_qa(jsonb,jsonb) to service_role;
create or replace view public.smart_catalog_route_card_preview_qa with (security_invoker=true) as
select w.source_qid,w.city_id,w.card_id,w.day,w.ord,r.gate card_gate,r.field_states,
 w.planning_window,public.smart_catalog_route_slot_preview_qa(w.planning_window,s.source_review->'fields'->'duration') draft_slot,
 false automatic_placement_allowed,false publication_authorized
from public.smart_catalog_route_windows_qa w join public.smart_catalog_canonical_staging_qa s using(source_qid)
join public.smart_catalog_staged_readiness_qa r using(source_qid);
revoke all on public.smart_catalog_route_card_preview_qa from public,anon,authenticated;
grant select on public.smart_catalog_route_card_preview_qa to service_role;
comment on view public.smart_catalog_route_card_preview_qa is 'QA planner contract: indicative weekly time window and estimated duration only; no automatic placement or publication.';
