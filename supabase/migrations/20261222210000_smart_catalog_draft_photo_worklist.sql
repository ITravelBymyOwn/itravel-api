-- Derived draft photo worklist. No image is approved or downloaded by this view.
create view public.smart_catalog_draft_photo_work_v1 with (security_invoker=true) as
with input as (
 select w.city_id,w.card_id,w.candidate_ordinal,w.priority,w.next_action as card_next_action,
        x.item->>'qid' as qid,x.item->>'photoStatus' photo_status,
        nullif(x.item->>'photoCandidate','') is not null as has_filename,
        case when jsonb_typeof(x.item->'photoEvidence')='object' then x.item->'photoEvidence' else '{}'::jsonb end as e
 from public.smart_catalog_card_work_v1 w
 join public.smart_catalog_cities c on c.id=w.city_id
 cross join lateral jsonb_array_elements(case when jsonb_typeof(c.payload->'candidates')='array' then c.payload->'candidates' else '[]'::jsonb end) with ordinality x(item,ordinality)
 where x.ordinality=w.candidate_ordinal
), checks as (
 select *,
  coalesce(e->>'source' ~ '^https://commons\.wikimedia\.org/wiki/File:',false) source_signal,
  coalesce(e->>'licenseUrl' ~ '^https?://creativecommons\.org/(licenses/(by|by-sa)/(2\.0|2\.5|3\.0|4\.0)|publicdomain/(zero|mark)/1\.0)/?$',false) commercial_license_signal,
  nullif(e->>'authorMetadata','') is not null author_signal
 from input
)
select city_id,card_id,candidate_ordinal,priority,qid,photo_status,has_filename,source_signal,commercial_license_signal,author_signal,
 case
 when card_next_action not in ('verify_official_source','discover_official_source') then 'wait_for_card_identity'
 when not has_filename then 'discover_photo'
 when e='{}'::jsonb then 'fetch_photo_metadata'
 when not (source_signal and commercial_license_signal and author_signal) then 'license_source_review'
 else 'verify_exact_subject_and_quality'
 end photo_next_action,
 false photo_approved
from checks;
revoke all on public.smart_catalog_draft_photo_work_v1 from public,anon,authenticated;
grant select on public.smart_catalog_draft_photo_work_v1 to service_role;
comment on view public.smart_catalog_draft_photo_work_v1 is 'Internal draft photo prioritization; license/author flags are signals only and never visual approval.';
