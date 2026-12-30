-- ITBMO QA only. Read-only shortlist for independent editorial review.
-- A P18/P180 match, community badge or positive source description is NOT visual
-- approval, permission to publish, or proof that the photograph is of this city.
with candidates as (
 select q.city_id,q.item_id,q.subject,c.item->>'file' as file,
        c.item->>'source' as source,c.item->>'license' as license,
        c.item->'validation'->>'mediaId' as media_id,
        c.item->'validation'->>'authorNormalized' as author,
        c.item->'validation'->>'priority' as priority,
        c.item->'validation'->>'method' as identity_method,
        c.item->'validation'->>'depictsMatch'='true' as depicts_match,
        case when jsonb_typeof(c.item->'validation'->'communityQuality')='array'
             then jsonb_array_length(c.item->'validation'->'communityQuality')>0 else false end as quality_signal,
        c.item->'editorialReview'->>'status' as editorial_status,
        case
          when c.item->'editorialReview'->>'status'='rejected' then 'rejected'
          when c.item->'editorialReview'->>'status'='deprioritized_visual_pending' then 'deprioritized'
          when c.item->'validation'->>'readyForPublication'='true'
            or q.evidence->>'publicationAuthorized'='true' then 'publication_flag_true'
          when c.item->'validation'->>'readyForPublication' is distinct from 'false'
            or q.evidence->>'publicationAuthorized' is distinct from 'false' then 'unverified_gate_state'
          when c.item->'validation'->>'priority' not in ('high','medium','standard')
            or c.item->'validation'->>'priority' is null
            or c.item->'validation'->>'restrictions' is distinct from 'false'
            or c.item->'validation'->>'conflictingAttribution' is distinct from 'false'
            or nullif(c.item->'validation'->>'authorNormalized','') is null
            or nullif(c.item->'validation'->>'mediaId','') is null
            or coalesce(c.item->>'source','') not like 'https://commons.wikimedia.org/wiki/File:%'
            or coalesce(c.item->>'license','') not in ('CC0','CC0 1.0','CC BY 4.0','CC BY-SA 4.0','CC BY-SA 3.0') then 'metadata_blocked'
          else 'awaiting_visual_review' end as review_bucket
 from public.smart_catalog_photo_queue q
 cross join lateral jsonb_array_elements(case when jsonb_typeof(q.evidence->'candidates')='array' then q.evidence->'candidates' else '[]'::jsonb end) c(item)
 where q.status='quality_review'
), ordered as (
 select *,row_number() over(partition by city_id,item_id order by
  (case when editorial_status='source_confirmed_visual_pending' then 1 else 0 end) desc,
  (case priority when 'high' then 3 when 'medium' then 2 else 1 end) desc,
  depicts_match desc nulls last,quality_signal desc,media_id) as per_subject
 from candidates where review_bucket='awaiting_visual_review'
), next_batch as (
 select city_id,item_id,subject,file,source,license,author,media_id,identity_method,
        depicts_match,quality_signal,editorial_status,false as publication_authorized
 from ordered where per_subject=1
 order by (case when editorial_status='source_confirmed_visual_pending' then 1 else 0 end) desc,
          (case priority when 'high' then 3 when 'medium' then 2 else 1 end) desc,
          depicts_match desc nulls last,quality_signal desc,city_id,item_id
 limit 12
)
select jsonb_build_object(
 'review_counts',(select coalesce(jsonb_object_agg(review_bucket,n),'{}'::jsonb) from (select review_bucket,count(*) n from candidates group by review_bucket)s),
 'queue_items_in_quality_review',(select count(*) from public.smart_catalog_photo_queue where status='quality_review'),
 'subjects_awaiting_visual_review',(select count(*) from ordered where per_subject=1),
 'next_batch',(select coalesce(jsonb_agg(to_jsonb(next_batch)),'[]'::jsonb) from next_batch),
 'publication_authorized',false
) as photo_review_worklist;
