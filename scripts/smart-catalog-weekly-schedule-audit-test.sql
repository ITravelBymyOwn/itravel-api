-- Read-only SQL fixtures: same schedule classifier as smart-catalog-dot-audit.sql.
with
schedule_cards as (select unnest(array['agreement','same_url','missing','conflict','partial','duplicate','overnight','closed_with_hours','different_sources','all_week']) source_qid),
schedule_current as (
 select * from (values
 ('agreement','a','https://a.example', '[{"day":"Monday","state":"open","opens":"09:00","closes":"17:00"}]'::jsonb),
 ('agreement','b','https://b.example', '[{"day":"Monday","state":"open","opens":"09:00","closes":"17:00"}]'),
 ('same_url','a','https://a.example', '[{"day":"Monday","state":"closed"}]'),
 ('same_url','b','https://a.example', '[{"day":"Monday","state":"closed"}]'),
 ('conflict','a','https://a.example', '[{"day":"Monday","state":"closed"}]'),
 ('conflict','b','https://b.example', '[{"day":"Monday","state":"open","opens":"09:00","closes":"17:00"}]'),
 ('partial','a','https://a.example', '[{"day":"Monday","state":"open","opens":"09:00"}]'),
 ('duplicate','a','https://a.example', '[{"day":"Monday","state":"closed"},{"day":"Monday","state":"closed"}]'),
 ('overnight','a','https://a.example', '[{"day":"Monday","state":"open","opens":"22:00","closes":"02:00"}]'),
 ('closed_with_hours','a','https://a.example','[{"day":"Monday","state":"closed","opens":"09:00","closes":"17:00"}]'),
 ('different_sources','a','https://a.example','[{"day":"Monday","state":"open","opens":"09:00"}]'),
 ('different_sources','b','https://b.example','[{"day":"Monday","state":"open","closes":"17:00"}]')
 ) v(source_qid,adapter,source_url,days)
 union all select 'all_week',a,'https://'||a||'.example', (select jsonb_agg(jsonb_build_object('day',d,'state','closed')) from unnest(array['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday']) d) from unnest(array['a','b']) a
),
schedule_weekdays(day,ord) as (values ('Monday',1),('Tuesday',2),('Wednesday',3),('Thursday',4),('Friday',5),('Saturday',6),('Sunday',7)),
schedule_observed as (
 select c.source_qid,c.adapter,c.source_url,d.item->>'day' as day,
 case
  when d.item->>'state'='closed' and not(d.item ? 'opens' or d.item ? 'closes') then jsonb_build_object('state','closed')
  when d.item->>'state'='open' and d.item->>'opens' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
   and d.item->>'closes' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
   and d.item->>'opens' < d.item->>'closes' then jsonb_build_object('state','open','opens',d.item->>'opens','closes',d.item->>'closes')
  else null end tuple
 from schedule_current c cross join lateral jsonb_array_elements(case when jsonb_typeof(c.days)='array' then c.days else '[]'::jsonb end) d(item)
 where d.item->>'day' in (select day from schedule_weekdays)
),
schedule_per_adapter as (
 select source_qid,adapter,source_url,day,
 case when count(*)=1 and count(tuple)=1 then (jsonb_agg(tuple)->0) else null end tuple
 from schedule_observed group by source_qid,adapter,source_url,day
),
schedule_daily as (
 select s.source_qid,w.day,w.ord,count(a.adapter) observations,count(a.adapter) filter(where a.tuple is null) invalid_observations,
 count(distinct a.tuple) distinct_schedules,count(distinct a.source_url) filter(where a.tuple is not null) supporting_urls,
 coalesce(jsonb_agg(distinct a.tuple) filter(where a.tuple is not null),'[]'::jsonb) alternatives
 from schedule_cards s cross join schedule_weekdays w left join schedule_per_adapter a on a.source_qid=s.source_qid and a.day=w.day
 group by s.source_qid,w.day,w.ord
),
schedule_classified as (
 select *,case when distinct_schedules>1 then 'conflict'
  when invalid_observations>0 then 'unsupported_or_incomplete'
  when observations=0 then 'missing_current_day'
  when distinct_schedules=1 and supporting_urls>=2 then 'corroborated_day_candidate'
  when distinct_schedules=1 and supporting_urls=1 then 'single_source_day_candidate'
  else 'missing_current_day' end state
 from schedule_daily
),
schedule_completion as (
 select source_qid,
 count(*) filter(where state='conflict') conflict_days,
 count(*) filter(where state='unsupported_or_incomplete') incomplete_days,
 count(*) filter(where state='missing_current_day') missing_days,
 count(*) filter(where state='single_source_day_candidate') single_source_days,
 count(*) filter(where state='corroborated_day_candidate') corroborated_days,
 jsonb_agg(jsonb_build_object('day',day,'state',state,'supporting_urls',supporting_urls,'invalid_observations',invalid_observations,'alternatives',alternatives) order by ord) days,
 case when count(*) filter(where state='conflict')>0 then 'blocked_conflict'
  when count(*) filter(where state in ('unsupported_or_incomplete','missing_current_day'))>0 then 'blocked_incomplete'
  when count(*) filter(where state='single_source_day_candidate')>0 then 'needs_corroboration'
  else 'weekly_candidate_only' end weekly_state,
 false publication_authorized
 from schedule_classified group by source_qid
),
expected(id,expected_day,expected_week) as (values
 ('agreement','corroborated_day_candidate','blocked_incomplete'),
 ('same_url','single_source_day_candidate','blocked_incomplete'),
 ('missing','missing_current_day','blocked_incomplete'),
 ('conflict','conflict','blocked_conflict'),
 ('partial','unsupported_or_incomplete','blocked_incomplete'),
 ('duplicate','unsupported_or_incomplete','blocked_incomplete'),
 ('overnight','unsupported_or_incomplete','blocked_incomplete'),
 ('closed_with_hours','unsupported_or_incomplete','blocked_incomplete'),
 ('different_sources','unsupported_or_incomplete','blocked_incomplete'),
 ('all_week','corroborated_day_candidate','weekly_candidate_only'))
select e.id,e.expected_day,d.state actual_day,e.expected_week,c.weekly_state actual_week,
 (d.state=e.expected_day and c.weekly_state=e.expected_week and not c.publication_authorized) passed
from expected e join schedule_classified d on d.source_qid=e.id and d.day='Monday' join schedule_completion c on c.source_qid=e.id order by e.id;