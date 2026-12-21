-- ITBMO Smart Catalog: read-only operational report, run only in authorized QA.
-- No customer records, secrets, or production configuration are queried.
with reviewed as (
  select c.id,c.country_code,c.city_name,c.payload,
         case when jsonb_typeof(c.payload->'candidates')='array'
           then c.payload->'candidates' else '[]'::jsonb end as candidates
  from public.smart_catalog_cities c where c.status='review'
), items as (
  select r.id as city_id,r.country_code,r.city_name,x.item,
         x.item->'cardDraft'->'quality' as quality
  from reviewed r cross join lateral jsonb_array_elements(r.candidates) x(item)
), category_counts as (
  select category,count(*) as candidate_count,count(distinct city_id) as city_count
  from items cross join lateral (
    select distinct jsonb_array_elements_text(
      case when jsonb_typeof(item->'cardDraft'->'categories')='array'
           then item->'cardDraft'->'categories' else '[]'::jsonb end) category
  ) t group by category
), language_counts as (
  select language,
    count(*) filter(where item->'cardDraft'->'sourceEvidence'->'languageEvidence'->language->>'description'='source') as source_text,
    count(*) filter(where item->'cardDraft'->'sourceEvidence'->'languageEvidence'->language->>'description'='type_template') as template_text,
    count(*) filter(where quality is not null and not (coalesce(item->'cardDraft'->'sourceEvidence'->'languageEvidence'->language->>'description','missing') in ('source','type_template'))) as missing_text
  from items cross join lateral unnest((select catalog_languages from public.smart_catalog_worker_control where id)) l(language)
  group by language
), gaps as (
  select gap,count(*) as candidate_count
  from items cross join lateral (
    select distinct jsonb_array_elements_text(
      case when jsonb_typeof(quality->'planningGaps')='array'
           then quality->'planningGaps' else '[]'::jsonb end) gap
  ) g group by gap
)
select jsonb_build_object(
 'checked_at',now(),
 'cities_by_status',(select jsonb_object_agg(status,n) from (select status,count(*) n from public.smart_catalog_cities group by status)c),
 'review_candidates',(select count(*) from items),
 'assessed_candidates',(select count(*) from items where quality is not null),
 'not_assessed',(select count(*) from items where quality is null),
 'classified',(select count(*) from items where quality->>'classification'='source_type_hint'),
 'location_supported',(select count(*) from items where quality->>'location'='source_supported'),
 'configured_language_drafts',(select count(*) from items where not exists(select 1 from unnest((select catalog_languages from public.smart_catalog_worker_control where id)) l where nullif(item->'cardDraft'->'description'->>l,'') is null or nullif(item->'cardDraft'->'labelByLanguage'->>l,'') is null)),
 'configured_language_source_only',(select count(*) from items where not exists(select 1 from unnest((select catalog_languages from public.smart_catalog_worker_control where id)) l where coalesce(item->'cardDraft'->'sourceEvidence'->'languageEvidence'->l->>'description','missing')<>'source' or coalesce(item->'cardDraft'->'sourceEvidence'->'languageEvidence'->l->>'name','missing')<>'source')),
 'ready_for_publication',(select count(*) from items where quality->>'readyForPublication'='true'),
 'categories',(select coalesce(jsonb_agg(to_jsonb(t) order by candidate_count desc),'[]'::jsonb) from category_counts t),
 'languages',(select coalesce(jsonb_agg(to_jsonb(t) order by language),'[]'::jsonb) from language_counts t),
 'planning_gaps',(select coalesce(jsonb_agg(to_jsonb(t) order by candidate_count desc,gap),'[]'::jsonb) from gaps t),
 'photos_by_status',(select jsonb_object_agg(status,n) from (select status,count(*) n from public.smart_catalog_photo_queue group by status)p),
 'database_bytes',pg_database_size(current_database()),
 'scheduler',(select jsonb_build_object('active',active,'schedule',schedule) from cron.job where jobname='itbmo-smart-catalog-qa-v2')
) as catalog_quality_report;
