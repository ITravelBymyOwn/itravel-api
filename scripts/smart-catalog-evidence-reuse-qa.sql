-- Read-only QA evidence reuse, gpfoqnnznncqisunmrlc ONLY.
-- Complements smart-catalog-dot-audit.sql: this is a targeted, separately
-- callable assessment, not another queue or cron. The broad daily audit must
-- not repeat the expensive join, so run this when optimizing enrichment.
-- Reuses already stored candidate observations, no network fetches, no writes.
-- A fresh, singly referenced claim is a verification candidate, not an
-- independently validated operational fact. Historical and multi-claim data
-- cannot be auto-published; preserve source and timestamps.
with p as (
 select v.source_qid,v.city_id,v.source_order,v.card,
  (c.payload->'candidates'->((v.source_order-1)::int)->'cardDraft')->'operationalEvidence' op,
  c.priority
 from public.smart_catalog_progressive_cards_v1 v join public.smart_catalog_cities c on c.id=v.city_id
), raw as (
 select p.source_qid,p.city_id,p.source_order,p.priority,f.k,f.v,
  case when pg_input_is_valid(p.op->>'observedAt','timestamp with time zone') then (p.op->>'observedAt')::timestamptz end observed_at
 from p cross join lateral jsonb_each(coalesce(p.op->'fields','{}'::jsonb)) f(k,v)
 where p.op->>'source'='https://www.wikidata.org/wiki/'||p.source_qid and p.op->>'version'='1'
  and f.k in ('address','postalCode','officialWebsite','heritage','accessibility')
), evidence as (
 select *,case when jsonb_typeof(v->'claims')='array' then jsonb_array_length(v->'claims') else 0 end claims,
 exists(select 1 from jsonb_array_elements(case when jsonb_typeof(v->'claims')='array' then v->'claims' else '[]'::jsonb end) claim
 where claim->>'qualified'='false' and claim->>'references'~'^[1-9][0-9]*$'
 and claim->'value' is not null and claim->'value'<>'null'::jsonb) referenced
 from raw
), fields as(
 select *,case when claims=1 and referenced and observed_at between now()-interval '7 days' and now() then 'fresh_single_reference_candidate'
 when claims=1 and referenced then 'historical_reference_candidate'
 when claims>1 and referenced then 'multiple_claims_review'
 else 'unreferenced_or_missing' end evidence_state
 from evidence
), per_card as(
 select city_id,source_qid,min(priority) priority,min(source_order) source_order,
 count(*) filter(where evidence_state='fresh_single_reference_candidate') fresh_fields,
 count(*) filter(where evidence_state='historical_reference_candidate') older_fields,
 array_agg(k order by k) filter(where evidence_state in ('fresh_single_reference_candidate','historical_reference_candidate')) candidate_fields
 from fields group by city_id,source_qid
), summary as(
 select k,count(*) total,count(*) filter(where evidence_state='fresh_single_reference_candidate') fresh_single_reference,
 count(*) filter(where evidence_state='historical_reference_candidate') historical_single_reference,
 count(*) filter(where evidence_state='multiple_claims_review') multiple_claims_review
 from fields group by k
)
select jsonb_build_object(
 'by_field',(select coalesce(jsonb_agg(to_jsonb(summary) order by k),'[]'::jsonb) from summary),
 'cards_with_fresh_reference',(select count(*) from per_card where fresh_fields>0),
 'cards_with_multiple_fresh_fields',(select count(*) from per_card where fresh_fields>1),
 'cards_with_historical_reference',(select count(*) from per_card where older_fields>0),
 'prioritized_reuse',(select coalesce(jsonb_agg(to_jsonb(s)),'[]'::jsonb) from (select city_id,source_qid,fresh_fields,older_fields,candidate_fields from per_card where fresh_fields+older_fields>0 order by (priority=0) desc,fresh_fields desc,(fresh_fields+older_fields) desc,source_order,priority,source_qid limit 25) s),
 'publication_authorized',false
) audit;
