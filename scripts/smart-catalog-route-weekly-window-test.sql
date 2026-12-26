with base as (
 select jsonb_build_object('source_url','https://a.example/visit','fields',jsonb_build_object('regularWeeklyHours',jsonb_build_array(jsonb_build_object('day','Tuesday','state','open','opens','08:15','closes','18:30')),'lastEntryMinutesBeforeClose',40)) a,
 jsonb_build_object('source_url','https://b.example/visit','fields',jsonb_build_object('regularWeeklyHours',jsonb_build_array(jsonb_build_object('day','Tuesday','state','open','opens','08:30','closes','18:30')),'lastEntryMinutesBeforeClose',50)) b
), fixtures(name,src,day,expected,start_min,end_min,entry_min,incomplete) as (
 select 'overlap',jsonb_build_array(a,b),'Tuesday','conservative_draft_window',510,1110,1060,false from base union all
 select 'matching',jsonb_build_array(a,jsonb_set(a,'{source_url}','"https://b.example/visit"')),'Tuesday','matching_draft_window',495,1110,1070,false from base union all
 select 'single',jsonb_build_array(a),'Tuesday','single_source_draft_window',495,1110,1070,false from base union all
 select 'same_url_not_corroboration',jsonb_build_array(a,jsonb_set(b,'{source_url}','"https://a.example/visit"')),'Tuesday','single_source_draft_window',510,1110,1060,false from base union all
 select 'one_missing_cutoff',jsonb_build_array(a,b#-'{fields,lastEntryMinutesBeforeClose}'),'Tuesday','conservative_draft_window',510,1110,1070,true from base union all
 select 'no_cutoff',jsonb_build_array(a#-'{fields,lastEntryMinutesBeforeClose}'),'Tuesday','single_source_draft_window',495,1110,null,true from base union all
 select 'closed',jsonb_build_array(jsonb_set(a,'{fields,regularWeeklyHours}','[{"day":"Tuesday","state":"closed"}]')),'Tuesday','closed_candidate',null,null,null,null from base union all
 select 'open_closed',jsonb_build_array(a,jsonb_set(b,'{fields,regularWeeklyHours}','[{"day":"Tuesday","state":"closed"}]')),'Tuesday','open_closed_conflict',null,null,null,null from base union all
 select 'no_overlap',jsonb_build_array(a,jsonb_set(b,'{fields,regularWeeklyHours}','[{"day":"Tuesday","state":"open","opens":"06:00","closes":"08:00"}]')),'Tuesday','no_common_interval',null,null,null,null from base union all
 select 'overnight',jsonb_build_array(jsonb_set(a,'{fields,regularWeeklyHours,0,closes}','"03:00"')),'Tuesday','unsupported_day_interval',null,null,null,null from base union all
 select 'split_unsupported',jsonb_build_array(jsonb_set(a,'{fields,regularWeeklyHours,0,intervals}','[]',true)),'Tuesday','unsupported_day_interval',null,null,null,null from base union all
 select 'duplicate',jsonb_build_array(jsonb_set(a,'{fields,regularWeeklyHours}',(a->'fields'->'regularWeeklyHours')||(a->'fields'->'regularWeeklyHours'))),'Tuesday','incomplete_or_duplicate_day',null,null,null,null from base union all
 select 'missing_day',jsonb_build_array(a,b),'Wednesday','incomplete_or_duplicate_day',null,null,null,null from base union all
 select 'no_sources','[]'::jsonb,'Tuesday','no_current_schedule',null,null,null,null union all
 select 'invalid_cutoff',jsonb_build_array(jsonb_set(a,'{fields,lastEntryMinutesBeforeClose}','-1')),'Tuesday','unsupported_entry_cutoff',null,null,null,null from base union all
 select 'restricted_sunday',jsonb_build_array(jsonb_set(jsonb_set(a,'{fields,regularWeeklyHours,0,day}','"Sunday"'),'{fields,sundayReligiousService}','{"from":"12:20","through":"13:30"}',true)),'Sunday','special_access_recheck',null,null,null,null from base union all
 select 'invalid_source','[{"source_url":"http://bad.example","fields":{"regularWeeklyHours":[]}}]'::jsonb,'Tuesday','invalid_source',null,null,null,null union all
 select 'no_common_entry',jsonb_build_array(a,jsonb_set(jsonb_set(b,'{fields,regularWeeklyHours,0,opens}','"18:00"'),'{fields,lastEntryMinutesBeforeClose}','0')),'Tuesday','no_common_entry',null,null,null,null from base
), results as (
 select name,expected,start_min,end_min,entry_min,incomplete,public.smart_catalog_weekly_route_window_qa(src,day) actual from fixtures
)
select count(*) tested,count(*) filter(where actual->>'state'=expected and (actual->>'earliestStartMinute')::int is not distinct from start_min and (actual->>'latestExitMinute')::int is not distinct from end_min and (actual->>'latestDocumentedEntryMinute')::int is not distinct from entry_min and (actual->>'entryCutoffIncomplete')::boolean is not distinct from incomplete and actual->'automaticPlacementAllowed'='false'::jsonb and actual->'publicationAuthorized'='false'::jsonb and actual->'dateSpecificRecheckRequired'='true'::jsonb) passed,
 jsonb_agg(jsonb_build_object('name',name,'expected',expected,'actual',actual)) filter(where not(actual->>'state'=expected and (actual->>'earliestStartMinute')::int is not distinct from start_min and (actual->>'latestExitMinute')::int is not distinct from end_min and (actual->>'latestDocumentedEntryMinute')::int is not distinct from entry_min and (actual->>'entryCutoffIncomplete')::boolean is not distinct from incomplete)) failures
from results;