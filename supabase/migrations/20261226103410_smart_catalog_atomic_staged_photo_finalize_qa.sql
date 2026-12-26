-- Atomic finalization of an already byte-verified private QA photo.
-- Storage object creation remains outside Postgres; no writes to Storage schema.
create or replace function public.smart_catalog_finalize_staged_photo_qa(
 p_asset jsonb, p_card jsonb, p_observation jsonb
) returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
 expected_asset public.smart_catalog_staged_photo_asset_qa%rowtype;
 expected_card public.smart_catalog_canonical_staging_qa%rowtype;
 expected_obs public.smart_catalog_draft_photo_observations%rowtype;
 a public.smart_catalog_staged_photo_asset_qa%rowtype;
 c public.smart_catalog_canonical_staging_qa%rowtype;
 o public.smart_catalog_draft_photo_observations%rowtype;
 changed_asset boolean := false;
 changed_card boolean := false;
begin
 if jsonb_typeof(p_asset) is distinct from 'object' or jsonb_typeof(p_card) is distinct from 'object'
    or jsonb_typeof(p_observation) is distinct from 'object' then
   raise exception 'invalid_snapshot';
 end if;
 expected_asset := jsonb_populate_record(null::public.smart_catalog_staged_photo_asset_qa,p_asset);
 expected_card := jsonb_populate_record(null::public.smart_catalog_canonical_staging_qa,p_card);
 expected_obs := jsonb_populate_record(null::public.smart_catalog_draft_photo_observations,p_observation);
 if expected_asset.sha256 is null or expected_asset.sha256 !~ '^[a-f0-9]{64}$'
    or expected_asset.source_qid is null or expected_asset.source_qid !~ '^Q[1-9][0-9]*$'
    or expected_asset.state is null or expected_asset.state not in ('visual_reviewed','stored_private')
    or expected_card.source_qid is distinct from expected_asset.source_qid
    or expected_obs.source_qid is distinct from expected_asset.source_qid
    or expected_obs.media_id is distinct from expected_asset.media_id
    or expected_obs.observed_day is distinct from expected_asset.observed_day
    or expected_card.publication_authorized is distinct from false
    or (expected_card.photo_sha256 is not null and expected_card.photo_sha256 <> expected_asset.sha256)
 then raise exception 'invalid_snapshot'; end if;

 -- Consistent lock order: observation, asset, canonical card. Recheck all evidence read by Edge.
 select * into o from public.smart_catalog_draft_photo_observations
 where source_qid=expected_asset.source_qid and media_id=expected_asset.media_id and observed_day=expected_asset.observed_day for share;
 if not found or to_jsonb(o) is distinct from to_jsonb(expected_obs) then raise exception 'observation_changed'; end if;
 select * into a from public.smart_catalog_staged_photo_asset_qa where sha256=expected_asset.sha256 for update;
 if not found or (to_jsonb(a)-'state') is distinct from (to_jsonb(expected_asset)-'state')
    or (expected_asset.state='stored_private' and a.state<>'stored_private')
 then raise exception 'asset_changed'; end if;
 select * into c from public.smart_catalog_canonical_staging_qa where source_qid=expected_asset.source_qid for update;
 if not found or c.publication_authorized is distinct from false
    or c.city_id is distinct from expected_card.city_id or c.card_id is distinct from expected_card.card_id
    or c.shared_fields->'identity' is distinct from expected_card.shared_fields->'identity'
    or c.city_id is distinct from o.city_id or c.card_id is distinct from o.card_id
    or (c.photo_sha256 is not null and c.photo_sha256<>a.sha256)
    or (expected_card.photo_sha256 is not null and c.photo_sha256 is distinct from expected_card.photo_sha256)
 then raise exception 'card_changed'; end if;
 if a.object_key is distinct from ('sha256/'||a.sha256||'.webp')
    or a.review_method is distinct from 'assistant_visual_inspection'
    or coalesce(length(trim(a.review_note)),0)=0
    or a.checked_at<o.checked_at or a.checked_at>now() or o.checked_at>now()
    or a.byte_size not between 30 and 60000 or greatest(a.width,a.height) not between 330 and 480
    or o.evidence->'photoApproved' is distinct from 'false'::jsonb
    or o.evidence->'publicationAuthorized' is distinct from 'false'::jsonb
    or o.evidence->>'state' is distinct from 'source_evidence'
    or c.shared_fields->'identity'->>'qid' is distinct from a.source_qid
    or c.shared_fields->'identity'->>'cityQid' is distinct from o.evidence->>'cityQid'
    or c.shared_fields->'identity'->>'countryQid' is distinct from o.evidence->>'countryQid'
 then raise exception 'invalid_evidence'; end if;
 -- Read-only metadata cross-check; actual byte hash is independently checked in Edge.
 if not exists(select 1 from storage.buckets b where b.id='itbmo-smart-catalog-photo-qa'
   and b.public=false and b.file_size_limit=60000 and b.allowed_mime_types=array['image/webp']::text[])
 then raise exception 'bucket_policy_changed'; end if;
 if not exists(select 1 from storage.objects s where s.bucket_id='itbmo-smart-catalog-photo-qa' and s.name=a.object_key
   and s.metadata->>'size'=a.byte_size::text and s.metadata->>'mimetype'='image/webp')
 then raise exception 'storage_metadata_mismatch'; end if;
 -- These writes commit together or neither commits. An already completed request is a no-op.
 if a.state='visual_reviewed' then
   update public.smart_catalog_staged_photo_asset_qa set state='stored_private' where sha256=a.sha256;
   changed_asset := true;
 end if;
 if c.photo_sha256 is null then
   update public.smart_catalog_canonical_staging_qa set photo_sha256=a.sha256 where source_qid=c.source_qid;
   changed_card := true;
 end if;
 return jsonb_build_object('ok',true,'source_qid',a.source_qid,'sha256',a.sha256,
   'asset_changed',changed_asset,'card_changed',changed_card,'publication','not_published');
end;
$$;
revoke all on function public.smart_catalog_finalize_staged_photo_qa(jsonb,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.smart_catalog_finalize_staged_photo_qa(jsonb,jsonb,jsonb) to service_role;
comment on function public.smart_catalog_finalize_staged_photo_qa(jsonb,jsonb,jsonb) is 'Service-only atomic QA link; Edge must independently verify actual private WebP bytes and provenance first.';
