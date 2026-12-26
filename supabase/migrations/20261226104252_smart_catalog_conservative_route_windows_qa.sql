-- Conservative, weekly draft-only route constraints from whole-source intervals.
-- Never treat the overlap as actual opening hours or date-specific availability.
create or replace function public.smart_catalog_weekly_route_window_qa(p_sources jsonb,p_day text)
returns jsonb language plpgsql immutable security invoker set search_path=''
as $$
declare
 src jsonb; f jsonb; item jsonb; day_row jsonb; n integer;
 m_open integer; m_close integer; m_cut integer;
 opening integer:=0; closing integer:=1440; last_entry integer:=1440;
 opens_count integer:=0; closed_count integer:=0; missing_cutoff integer:=0;
 urls text[]:='{}'; intervals jsonb:='[]'; distinct_intervals integer;
 restricted boolean:=false; result jsonb;
 common jsonb:=jsonb_build_object('dateSpecificRecheckRequired',true,'automaticPlacementAllowed',false,'publicationAuthorized',false);
begin
 if p_day is null or p_day not in ('Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday')
 or jsonb_typeof(p_sources) is distinct from 'array' then return common||jsonb_build_object('state','invalid_input'); end if;
 if jsonb_array_length(p_sources)>20 then return common||jsonb_build_object('state','source_limit'); end if;
 for src in select value from jsonb_array_elements(p_sources) loop
  f:=src->'fields';
  if jsonb_typeof(f) is distinct from 'object' then return common||jsonb_build_object('state','invalid_source'); end if;
  -- Sources unrelated to weekly hours are not counted as interval sources.
  if not(f ? 'regularWeeklyHours') then continue; end if;
  if src->>'source_url' is null or src->>'source_url' !~ '^https://[^[:space:]]+$'
  or jsonb_typeof(f->'regularWeeklyHours') is distinct from 'array'
  then return common||jsonb_build_object('state','invalid_source'); end if;
  if not((src->>'source_url')=any(urls)) then urls:=array_append(urls,src->>'source_url'); end if;
  day_row:=null;n:=0;
  for item in select value from jsonb_array_elements(f->'regularWeeklyHours') loop
   if item->>'day'=p_day then n:=n+1;day_row:=item;end if;
  end loop;
  if n<>1 then return common||jsonb_build_object('state','incomplete_or_duplicate_day'); end if;
  if p_day='Sunday' and f ? 'sundayReligiousService' then restricted:=true; end if;
  if day_row->>'state'='closed' and (day_row-'day'-'state')='{}'::jsonb then
   closed_count:=closed_count+1;intervals:=intervals||jsonb_build_array(day_row);continue;
  end if;
  if day_row->>'state' is distinct from 'open' or (day_row-'day'-'state'-'opens'-'closes')<>'{}'::jsonb
  or coalesce(day_row->>'opens','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
  or coalesce(day_row->>'closes','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
  then return common||jsonb_build_object('state','unsupported_day_interval'); end if;
  m_open:=split_part(day_row->>'opens',':',1)::int*60+split_part(day_row->>'opens',':',2)::int;
  m_close:=split_part(day_row->>'closes',':',1)::int*60+split_part(day_row->>'closes',':',2)::int;
  if m_open>=m_close then return common||jsonb_build_object('state','unsupported_day_interval'); end if;
  opens_count:=opens_count+1;opening:=greatest(opening,m_open);closing:=least(closing,m_close);
  if f ? 'lastEntryMinutesBeforeClose' then
   if jsonb_typeof(f->'lastEntryMinutesBeforeClose') is distinct from 'number'
   or coalesce(f->>'lastEntryMinutesBeforeClose','') !~ '^[0-9]{1,3}$'
   then return common||jsonb_build_object('state','unsupported_entry_cutoff'); end if;
   m_cut:=(f->>'lastEntryMinutesBeforeClose')::int;
   if m_cut>m_close-m_open then return common||jsonb_build_object('state','unsupported_entry_cutoff'); end if;
   last_entry:=least(last_entry,m_close-m_cut);
  else missing_cutoff:=missing_cutoff+1;
  end if;
  intervals:=intervals||jsonb_build_array(day_row||jsonb_build_object('cutoff',f->'lastEntryMinutesBeforeClose'));
 end loop;
 select count(distinct value) into distinct_intervals from jsonb_array_elements(intervals);
 common:=common||jsonb_build_object('sourceUrls',to_jsonb(urls),'sourceCount',cardinality(urls),'sourceRows',opens_count+closed_count,'distinctIntervals',distinct_intervals);
 if opens_count+closed_count=0 then return common||jsonb_build_object('state','no_current_schedule');end if;
 if opens_count=0 then return common||jsonb_build_object('state','closed_candidate');end if;
 if closed_count>0 then return common||jsonb_build_object('state','open_closed_conflict');end if;
 if restricted then return common||jsonb_build_object('state','special_access_recheck');end if;
 if opening>=closing then return common||jsonb_build_object('state','no_common_interval');end if;
 if last_entry<opening then return common||jsonb_build_object('state','no_common_entry');end if;
 result:=jsonb_build_object(
   'state',case when cardinality(urls)=1 then 'single_source_draft_window' when distinct_intervals=1 then 'matching_draft_window' else 'conservative_draft_window' end,
   'earliestStartMinute',opening,'latestExitMinute',closing,
   'latestDocumentedEntryMinute',case when missing_cutoff=opens_count then null else least(last_entry,closing) end,
   'entryCutoffIncomplete',missing_cutoff>0,'maxIntervalMinutes',closing-opening,
   'sourceDifferencesRetained',distinct_intervals>1);
 return common||result;
end $$;
revoke all on function public.smart_catalog_weekly_route_window_qa(jsonb,text) from public,anon,authenticated;
grant execute on function public.smart_catalog_weekly_route_window_qa(jsonb,text) to service_role;
create or replace view public.smart_catalog_route_windows_qa with (security_invoker=true) as
with latest as (
 select distinct on (s.source_qid,o.adapter) s.source_qid,o.adapter,o.source_url,o.checked_at,o.valid_until,o.state,o.evidence->'fields' fields
 from public.smart_catalog_canonical_staging_qa s join public.smart_catalog_official_source_observations o on s.source_qid=o.source_qid and s.city_id=o.city_id and s.card_id=o.card_id
 order by s.source_qid,o.adapter,o.checked_at desc,o.observed_day desc
), grouped as (
 select source_qid,jsonb_agg(jsonb_build_object('source_url',source_url,'fields',fields) order by adapter)
 filter(where state='source_evidence' and checked_at<=now() and valid_until>now() and fields ? 'regularWeeklyHours') current_schedule,
 count(*) filter(where state<>'source_evidence' or checked_at>now() or valid_until<=now()) stale_or_failed_sources
 from latest group by source_qid
), days(day,ord) as (values ('Monday',1),('Tuesday',2),('Wednesday',3),('Thursday',4),('Friday',5),('Saturday',6),('Sunday',7))
select s.source_qid,s.city_id,s.card_id,d.day,d.ord,
 public.smart_catalog_weekly_route_window_qa(coalesce(g.current_schedule,'[]'::jsonb),d.day) planning_window,
 coalesce(g.stale_or_failed_sources,0) stale_or_failed_sources,
 false publication_authorized
from public.smart_catalog_canonical_staging_qa s cross join days d left join grouped g on g.source_qid=s.source_qid;
revoke all on public.smart_catalog_route_windows_qa from public,anon,authenticated;
grant select on public.smart_catalog_route_windows_qa to service_role;
comment on view public.smart_catalog_route_windows_qa is 'Internal QA weekly route draft candidates only; not public hours, date-specific availability, or permission to schedule/publish.';
