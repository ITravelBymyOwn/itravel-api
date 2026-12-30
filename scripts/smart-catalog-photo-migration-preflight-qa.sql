-- QA read-only photo migration preflight. Returns only aggregates, no URLs, keys,
-- binary data or credentials. A metadata match is NOT a binary checksum or publication approval.
WITH assets AS (
 SELECT a.sha256,a.state,a.object_key,a.byte_size,o.id AS object_id,
        o.metadata->>'size' AS stored_size,b.public AS bucket_public
 FROM public.smart_catalog_staged_photo_asset_qa a
 LEFT JOIN storage.objects o ON o.bucket_id='itbmo-smart-catalog-photo-qa' AND o.name=a.object_key
 LEFT JOIN storage.buckets b ON b.id=o.bucket_id
), prepared AS (
 SELECT state,sha256,bytes,width,height,source_photo FROM public.smart_catalog_photo_prepared
), canonical AS (
 SELECT c.photo_sha256,c.publication_authorized,a.sha256 AS matched_asset
 FROM public.smart_catalog_canonical_staging_qa c
 LEFT JOIN public.smart_catalog_staged_photo_asset_qa a ON a.sha256=c.photo_sha256
)
SELECT jsonb_build_object(
 'gate','qa_photo_metadata_only_not_transfer_approval',
 'prepared',jsonb_build_object('total',(SELECT count(*) FROM prepared),
   'prepared_with_hash',(SELECT count(*) FROM prepared WHERE state='prepared' AND sha256 ~ '^[0-9a-f]{64}$'),
   'missing_license_or_credit',(SELECT count(*) FROM prepared WHERE state='prepared' AND
      (nullif(btrim(source_photo->>'license'),'') IS NULL OR nullif(btrim(source_photo->>'licenseUrl'),'') IS NULL OR
       nullif(btrim(source_photo->>'author'),'') IS NULL OR nullif(btrim(source_photo->>'source'),'') IS NULL)),
   'invalid_dimensions_or_size',(SELECT count(*) FROM prepared WHERE state='prepared' AND
      (coalesce(width,0)<=0 OR coalesce(height,0)<=0 OR coalesce(bytes,0)<=0))),
 'staged',jsonb_build_object('total',(SELECT count(*) FROM assets),
   'stored_private',(SELECT count(*) FROM assets WHERE state='stored_private'),
   'missing_object',(SELECT count(*) FROM assets WHERE state='stored_private' AND object_id IS NULL),
   'size_mismatch',(SELECT count(*) FROM assets WHERE state='stored_private' AND
       (stored_size IS NULL OR (CASE WHEN stored_size ~ '^[0-9]+$' THEN stored_size::numeric END) IS DISTINCT FROM byte_size::numeric)),
   'public_or_missing_bucket',(SELECT count(*) FROM assets WHERE state='stored_private' AND bucket_public IS DISTINCT FROM false),
   'invalid_hash_format',(SELECT count(*) FROM assets WHERE state='stored_private' AND (sha256 ~ '^[0-9a-f]{64}$') IS DISTINCT FROM true)),
 'canonical',jsonb_build_object('total',(SELECT count(*) FROM canonical),
   'missing_asset_reference',(SELECT count(*) FROM canonical WHERE photo_sha256 IS NOT NULL AND matched_asset IS NULL),
   'publication_authorized',(SELECT count(*) FROM canonical WHERE publication_authorized)),
 'binary_sha256_recomputed',false,
 'destination_verified',false
) AS photo_preflight;
