with base as (select '{"state":"conservative_draft_window","earliestStartMinute":510,"latestExitMinute":1110,"latestDocumentedEntryMinute":1060,"entryCutoffIncomplete":true}'::jsonb w,'{"state":"estimate_only","method":"type_budget_default","minutes_range":[30,60]}'::jsonb d), fixtures(name,w,d,expected,latest,cutoff) as (
 select 'reserve_max',w,d,'estimated_duration_fits_draft_window',1050,true from base union all
 select 'entry_limit',w,jsonb_set(d,'{minutes_range}','[15,30]'),'estimated_duration_fits_draft_window',1060,true from base union all
 select 'known_cutoff',jsonb_set(w,'{entryCutoffIncomplete}','false'),d,'estimated_duration_fits_draft_window',1050,false from base union all
 select 'missing_cutoff',w-'latestDocumentedEntryMinute',d,'estimated_duration_fits_draft_window',1050,true from base union all
 select 'duration_too_long',w,jsonb_set(d,'{minutes_range}','[30,601]'),'duration_does_not_fit',null,null from base union all
 select 'closed',jsonb_set(w,'{state}','"closed_candidate"'),d,'blocked_weekly_window',null,null from base union all
 select 'restricted',jsonb_set(w,'{state}','"special_access_recheck"'),d,'blocked_weekly_window',null,null from base union all
 select 'unknown_duration',w,'{}','duration_not_supported',null,null from base union all
 select 'inverted_duration',w,jsonb_set(d,'{minutes_range}','[60,30]'),'invalid_duration_range',null,null from base union all
 select 'fractional_duration',w,jsonb_set(d,'{minutes_range}','[30.5,60]'),'invalid_duration_range',null,null from base union all
 select 'invalid_window',jsonb_set(w,'{latestExitMinute}','1500'),d,'invalid_window',null,null from base union all
 select 'entry_outside_window',jsonb_set(w,'{latestDocumentedEntryMinute}','1200'),d,'invalid_window',null,null from base
), results as (select *,public.smart_catalog_route_slot_preview_qa(w,d) actual from fixtures)
select count(*) tested,count(*) filter(where actual->>'state'=expected and (actual->>'latestStartMinute')::int is not distinct from latest and (actual->>'entryCutoffRecheckRequired')::boolean is not distinct from cutoff and actual->'automaticPlacementAllowed'='false'::jsonb and actual->'publicationAuthorized'='false'::jsonb) passed from results;