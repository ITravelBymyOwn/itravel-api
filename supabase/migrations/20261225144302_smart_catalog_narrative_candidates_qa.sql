-- QA-only dynamic field reconciliation; no mutation, no approval, no transfer of data.
-- Read the latest observation for each reviewed source whether successful or not.
create or replace view public.smart_catalog_staged_field_reconciliation_qa with (security_invoker=true) as
with latest as (
 select distinct on (s.source_qid,o.adapter)
 s.source_qid,o.adapter,o.source_url,o.state,o.checked_at,o.valid_until,o.evidence->'fields' f
 from public.smart_catalog_canonical_staging_qa s
 join public.smart_catalog_official_source_observations o on o.source_qid=s.source_qid and o.city_id=s.city_id and o.card_id=s.card_id
 order by s.source_qid,o.adapter,o.checked_at desc,o.observed_day desc
), current_evidence as (
 select * from latest where state='source_evidence' and checked_at<=now() and valid_until>now()
), claims as (
 select e.source_qid,e.adapter,e.source_url,e.checked_at,e.valid_until,'weekly.'||(d->>'day')||'.'||v.key field,v.value
 from current_evidence e cross join lateral jsonb_array_elements(case when jsonb_typeof(f->'regularWeeklyHours')='array' then f->'regularWeeklyHours' else '[]'::jsonb end) d
 cross join lateral jsonb_each(d-'day') v
 where d->>'day' in ('Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday')
 and ((v.key='state' and v.value#>>'{}' in ('open','closed'))
 or (d->>'state'='open' and v.key in ('opens','closes') and v.value#>>'{}' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'))
 union all
 select e.source_qid,e.adapter,e.source_url,e.checked_at,e.valid_until,'visit.'||v.key,v.value
 from current_evidence e cross join lateral jsonb_each(case when jsonb_typeof(f)='object' then f else '{}'::jsonb end) v
 where (v.key in ('lastEntryMinutesBeforeClose','adultPriceEUR','reservationFeeEUR') and jsonb_typeof(v.value)='number')
 or (v.key in ('individualReservationRequired','formerGrainMarket','renaissanceSculptureMuseum','mobilityAccessFacilities','restrooms') and jsonb_typeof(v.value)='boolean')
 or (v.key='sundayReligiousService' and jsonb_typeof(v.value)='object')
), fields as (
 select source_qid,field,count(distinct source_url) sources,count(distinct value) distinct_values,
 jsonb_agg(distinct value) values,
 jsonb_agg(jsonb_build_object('source',source_url,'adapter',adapter,'value',value,'checked_at',checked_at,'valid_until',valid_until) order by source_url) evidence
 from claims group by source_qid,field
), summarized as (
 select source_qid,count(*) filter(where distinct_values>1) conflicts,
 jsonb_object_agg(field,jsonb_build_object('state',case when distinct_values>1 then 'conflict' when sources>1 then 'corroborated_source_candidate' else 'single_source_candidate' end,'values',values,'sources',sources,'evidence',evidence)) field_review
 from fields group by source_qid
), availability as (
 select source_qid,count(*) source_count,count(*) filter(where state='source_evidence' and checked_at<=now() and valid_until>now()) current_sources,
 jsonb_agg(jsonb_build_object('source',source_url,'adapter',adapter,'state',state,'checked_at',checked_at,'valid_until',valid_until) order by adapter) source_states
 from latest group by source_qid
)
select s.source_qid,s.active_slot,coalesce(a.source_count,0) source_count,coalesce(a.current_sources,0) current_sources,
 coalesce(a.source_count,0)-coalesce(a.current_sources,0) stale_or_failed_sources,
 coalesce(f.conflicts,0) field_conflicts,coalesce(f.field_review,'{}'::jsonb) field_review,
 coalesce(a.source_states,'[]'::jsonb) source_states,
 case when coalesce(a.current_sources,0)=0 then 'no_current_source'
 when coalesce(f.conflicts,0)>0 then 'conflict'
 when a.source_count>a.current_sources then 'source_refresh_required'
 else 'source_candidates_require_editorial_review' end as state,
 false as publication_authorized
 from public.smart_catalog_canonical_staging_qa s left join summarized f using(source_qid) left join availability a using(source_qid);
revoke all on public.smart_catalog_staged_field_reconciliation_qa from public,anon,authenticated;
grant select on public.smart_catalog_staged_field_reconciliation_qa to service_role;
comment on view public.smart_catalog_staged_field_reconciliation_qa is 'Dynamic candidate-only field-level reconciliation, including source freshness. A consensus never authorizes publication.';

-- Recompute only from fresh reconciled fact candidates and exact locale profile. No stored copies.
-- Two corroborating reviewed source URLs are required for each added fact; same-operator
-- translations are not independent corroboration. Output remains an unvalidated template.
create function public.smart_catalog_narrative_template_qa(p_lang text,p_base jsonb,p_fields jsonb)
returns jsonb language sql immutable security invoker set search_path='' as $$
 with f as (
  select coalesce(p_fields->'visit.formerGrainMarket'->>'state'='corroborated_source_candidate'
       and p_fields->'visit.formerGrainMarket'->'values'='[true]'::jsonb,false) grain,
         coalesce(p_fields->'visit.renaissanceSculptureMuseum'->>'state'='corroborated_source_candidate'
       and p_fields->'visit.renaissanceSculptureMuseum'->'values'='[true]'::jsonb,false) sculptures
 ), lexicon(lang,grain,sculptures) as (values
 ('es','El edificio albergó un mercado de grano.','El museo reúne esculturas del Renacimiento.'),
 ('en','The building once housed a grain market.','The museum contains Renaissance sculptures.'),
 ('de','Das Gebäude beherbergte einst einen Getreidemarkt.','Das Museum beherbergt Skulpturen der Renaissance.'),
 ('fr','Le bâtiment abritait autrefois un marché aux grains.','Le musée présente des sculptures de la Renaissance.'),
 ('pt','O edifício abrigou um mercado de grãos.','O museu reúne esculturas do Renascimento.'),
 ('it','L’edificio ospitava un mercato del grano.','Il museo custodisce sculture del Rinascimento.')
 )
 select case when l.lang is null or p_base->>'state' is distinct from 'structured_template_candidate'
      or p_base->'validated' is distinct from 'false'::jsonb
      or p_base->>'method' is distinct from 'structured-v1'
      or nullif(p_base->>'name','') is null or nullif(p_base->>'description','') is null
 then jsonb_build_object('state','missing_base_or_lexicon','validated',false)
 else jsonb_build_object('state',case when f.grain or f.sculptures then 'history_template_candidate' else 'base_only' end,
  'method','history-v1','validated',false,'name',p_base->>'name',
  'description',concat_ws(' ',p_base->>'description',case when f.grain then l.grain end,case when f.sculptures then l.sculptures end),
  'base_provenance',jsonb_build_object('name_source',p_base->'name_source','city_label_source',p_base->'city_label_source','fact_keys',p_base->'fact_keys'),
  'history_evidence',jsonb_strip_nulls(jsonb_build_object('formerGrainMarket',case when f.grain then p_fields->'visit.formerGrainMarket' end,
     'renaissanceSculptureMuseum',case when f.sculptures then p_fields->'visit.renaissanceSculptureMuseum' end)))
 end from f left join lexicon l on l.lang=p_lang;
$$;
revoke all on function public.smart_catalog_narrative_template_qa(text,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.smart_catalog_narrative_template_qa(text,jsonb,jsonb) to service_role;
create view public.smart_catalog_narrative_candidates_qa with (security_invoker=true) as
select s.source_qid,s.active_slot,l.lang,p.source_revision,
 public.smart_catalog_narrative_template_qa(l.lang,
   case when p.state='candidate' and p.valid_until>now() and p.registry=c.catalog_languages then p.candidates->l.lang else null end,
   r.field_review) candidate,false publication_authorized
from public.smart_catalog_canonical_staging_qa s
cross join public.smart_catalog_worker_control c
cross join lateral unnest(c.catalog_languages) l(lang)
left join public.smart_catalog_structured_profile_qa p on p.source_qid=s.source_qid
left join public.smart_catalog_staged_field_reconciliation_qa r on r.source_qid=s.source_qid
where c.id;
revoke all on public.smart_catalog_narrative_candidates_qa from public,anon,authenticated;
grant select on public.smart_catalog_narrative_candidates_qa to service_role;
comment on view public.smart_catalog_narrative_candidates_qa is 'Derived candidate-only locale templates with current reconciled historical facts; not certified or published.';
