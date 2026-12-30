-- QA ONLY (gpfoqnnznncqisunmrlc). Evidence/asset-metadata rehearsal, not cross-project migration.
-- Observed 2026-12-30: 6 official + 2 photo observations + 1 asset + 1 canonical card;
-- 0 differences, 0 reimport inserts, 0 persistent scratch objects. 3 unmapped Storage objects excluded.
-- Structured-profile operational state and photo binaries deliberately excluded; separate target still required.
-- No data leaves QA; no storage/cron/auth/payment writes; rollback all temporary objects.
BEGIN ISOLATION LEVEL REPEATABLE READ;
SET LOCAL statement_timeout='45s';
SET LOCAL lock_timeout='3s';
SET LOCAL search_path=pg_temp,public,pg_catalog;
CREATE TEMP TABLE transfer_evidence_metrics(name text primary key, source_rows bigint, restored_rows bigint, differences bigint, retry_inserts bigint) ON COMMIT DROP;
CREATE TEMP TABLE transfer_evidence_city_ids(id text primary key) ON COMMIT DROP;
INSERT INTO transfer_evidence_city_ids SELECT id FROM public.smart_catalog_cities;
DO $$
DECLARE s record; n bigint; restored bigint; diff bigint; retry bigint; source_sql text; insert_cols text;
BEGIN
 FOR s IN SELECT * FROM (VALUES
 ('smart_catalog_official_source_observations','transfer_official','city_id,card_id,adapter,observed_day,source_qid,source_url,state,evidence,checked_at,valid_until','state <> ''running'''),
 ('smart_catalog_draft_photo_observations','transfer_photo_observation','source_qid,media_id,observed_day,city_id,card_id,evidence,checked_at','true'),
 ('smart_catalog_staged_photo_asset_qa','transfer_photo_asset','sha256,source_qid,media_id,observed_day,width,height,byte_size,source_thumb,review_method,review_note,checked_at,state,object_key','state = ''stored_private'''),
 ('smart_catalog_canonical_staging_qa','transfer_canonical','source_qid,active_slot,city_id,card_id,shared_fields,translations,source_review,photo_sha256,created_at,publication_authorized','NOT publication_authorized')
 ) t(src,dst,cols,filter) LOOP
  -- Literal allowlist above: no arbitrary tables, control/lease/secret rows or payload output.
  insert_cols:=CASE WHEN s.src='smart_catalog_staged_photo_asset_qa' THEN replace(s.cols,',object_key','') ELSE s.cols END;
  source_sql:=format('SELECT %s FROM public.%I WHERE %s',s.cols,s.src,s.filter);
  EXECUTE format('CREATE TEMP TABLE %I (LIKE public.%I INCLUDING ALL) ON COMMIT DROP',s.dst,s.src);
  EXECUTE format('ALTER TABLE pg_temp.%I ENABLE ROW LEVEL SECURITY',s.dst);
  EXECUTE format('REVOKE ALL ON pg_temp.%I FROM PUBLIC,anon,authenticated',s.dst);
  EXECUTE format('CREATE TEMP TABLE %I ON COMMIT DROP AS SELECT to_jsonb(x) AS record FROM (%s) x',s.dst||'_envelope',source_sql);
  EXECUTE format('INSERT INTO pg_temp.%I (%s) SELECT %s FROM pg_temp.%I e CROSS JOIN LATERAL jsonb_populate_record(NULL::pg_temp.%I,e.record) r ON CONFLICT DO NOTHING',s.dst,insert_cols,insert_cols,s.dst||'_envelope',s.dst);
  EXECUTE format('SELECT count(*) FROM pg_temp.%I',s.dst||'_envelope') INTO n;
  EXECUTE format('SELECT count(*) FROM pg_temp.%I',s.dst) INTO restored;
  EXECUTE format('SELECT count(*) FROM ((SELECT record FROM pg_temp.%I EXCEPT ALL SELECT to_jsonb(t) FROM pg_temp.%I t) UNION ALL (SELECT to_jsonb(t) FROM pg_temp.%I t EXCEPT ALL SELECT record FROM pg_temp.%I)) d',s.dst||'_envelope',s.dst,s.dst,s.dst||'_envelope') INTO diff;
  EXECUTE format('INSERT INTO pg_temp.%I (%s) SELECT %s FROM pg_temp.%I e CROSS JOIN LATERAL jsonb_populate_record(NULL::pg_temp.%I,e.record) r ON CONFLICT DO NOTHING',s.dst,insert_cols,insert_cols,s.dst||'_envelope',s.dst);
  GET DIAGNOSTICS retry=ROW_COUNT;
  INSERT INTO transfer_evidence_metrics VALUES(s.src,n,restored,diff,retry);
  IF n=0 OR n<>restored OR diff<>0 OR retry<>0 THEN RAISE EXCEPTION 'Evidence rehearsal failed for %',s.src; END IF;
 END LOOP;
END $$;
-- LIKE does not clone FKs. Rebuild them against temporary targets, never QA source.
ALTER TABLE transfer_official ADD FOREIGN KEY (city_id) REFERENCES transfer_evidence_city_ids(id);
ALTER TABLE transfer_photo_observation ADD FOREIGN KEY (city_id) REFERENCES transfer_evidence_city_ids(id);
ALTER TABLE transfer_photo_asset ADD FOREIGN KEY (source_qid,media_id,observed_day) REFERENCES transfer_photo_observation(source_qid,media_id,observed_day);
ALTER TABLE transfer_canonical ADD FOREIGN KEY (city_id) REFERENCES transfer_evidence_city_ids(id);
ALTER TABLE transfer_canonical ADD FOREIGN KEY (photo_sha256,source_qid) REFERENCES transfer_photo_asset(sha256,source_qid);
DO $$
BEGIN
 IF EXISTS(SELECT 1 FROM transfer_canonical WHERE publication_authorized) THEN RAISE EXCEPTION 'Publication must remain false'; END IF;
 IF EXISTS(SELECT 1 FROM transfer_photo_asset a WHERE NOT EXISTS(SELECT 1 FROM storage.objects o WHERE o.bucket_id='itbmo-smart-catalog-photo-qa' AND o.name=a.object_key AND o.metadata->>'size'=a.byte_size::text AND o.metadata->>'mimetype'='image/webp')) THEN RAISE EXCEPTION 'Source private photo object metadata mismatch'; END IF;
END $$;
SELECT jsonb_build_object('gate','qa_evidence_metadata_roundtrip_only','tables',(SELECT jsonb_agg(to_jsonb(m) ORDER BY name) FROM transfer_evidence_metrics m),'source_object_metadata_matches',true,'binary_transfer_verified',false,'independent_project_verified',false,'publication_authorized',false,'unmapped_storage_objects',(SELECT count(*) FROM storage.objects o WHERE o.bucket_id='itbmo-smart-catalog-photo-qa' AND NOT EXISTS(SELECT 1 FROM transfer_photo_asset a WHERE a.object_key=o.name))) result;
ROLLBACK;
