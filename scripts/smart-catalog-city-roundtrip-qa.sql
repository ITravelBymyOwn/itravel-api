-- QA ONLY: same-database, transaction-local clone. No persistent objects, cron,
-- users, payments, secrets, or storage writes. Run as QA administrator only.
-- This is NOT a production migration or a cross-project import rehearsal.
BEGIN ISOLATION LEVEL REPEATABLE READ;
SET LOCAL statement_timeout = '70s';
SET LOCAL lock_timeout = '3s';
SET LOCAL search_path = pg_temp, public, pg_catalog;

-- Do not blindly export full rows: retain explicit catalogue fields, dropping
-- operational lease and retry state. In-flight work returns to the queue.
CREATE TEMP TABLE transfer_city_envelope ON COMMIT DROP AS
SELECT id, jsonb_build_object(
 'id',id,'country_code',country_code,'city_name',city_name,
 'status',CASE WHEN status='researching' THEN 'queued' ELSE status END,
 'payload',payload,'research_evidence',research_evidence,'priority',priority,
 'seed_qid',seed_qid,'created_at',created_at,'updated_at',updated_at
) AS record FROM public.smart_catalog_cities;

CREATE TEMP TABLE transfer_city_target (LIKE public.smart_catalog_cities INCLUDING ALL) ON COMMIT DROP;
ALTER TABLE pg_temp.transfer_city_target ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON pg_temp.transfer_city_target FROM PUBLIC, anon, authenticated;

-- The exact record format is used for both initial copy and repeated copy;
-- unknown keys are not imported, existing identities are not overwritten.
INSERT INTO pg_temp.transfer_city_target
 (id,country_code,city_name,status,payload,research_evidence,priority,seed_qid,created_at,updated_at,attempt_count,lease_id,lease_until,retry_after)
SELECT r.id,r.country_code,r.city_name,r.status,r.payload,r.research_evidence,r.priority,r.seed_qid,r.created_at,r.updated_at,0,NULL,NULL,NULL
FROM pg_temp.transfer_city_envelope e
CROSS JOIN LATERAL jsonb_to_record(e.record) AS r(id text,country_code text,city_name text,status text,payload jsonb,research_evidence jsonb,priority integer,seed_qid text,created_at timestamptz,updated_at timestamptz)
ON CONFLICT(id) DO NOTHING;

-- Re-import identical snapshot; target must retain existing rows, not overwrite.
CREATE TEMP TABLE transfer_city_retry ON COMMIT DROP AS
WITH inserted AS (
 INSERT INTO pg_temp.transfer_city_target
 (id,country_code,city_name,status,payload,research_evidence,priority,seed_qid,created_at,updated_at,attempt_count,lease_id,lease_until,retry_after)
 SELECT r.id,r.country_code,r.city_name,r.status,r.payload,r.research_evidence,r.priority,r.seed_qid,r.created_at,r.updated_at,0,NULL,NULL,NULL
 FROM pg_temp.transfer_city_envelope e
 CROSS JOIN LATERAL jsonb_to_record(e.record) AS r(id text,country_code text,city_name text,status text,payload jsonb,research_evidence jsonb,priority integer,seed_qid text,created_at timestamptz,updated_at timestamptz)
 ON CONFLICT(id) DO NOTHING RETURNING id
) SELECT count(*) inserted FROM inserted;

-- Existing destination contents may differ. Do not equate ON CONFLICT DO NOTHING
-- with integrity. Deliberately change one target row inside a subtransaction;
-- exact comparison must detect the collision and abort without touching source.
CREATE TEMP TABLE transfer_city_collision_result (rejected boolean NOT NULL, differing_rows integer NOT NULL) ON COMMIT DROP;
DO $collision$
DECLARE picked text; differing integer := 0; rejected boolean := false;
BEGIN
 SELECT id INTO STRICT picked FROM pg_temp.transfer_city_envelope ORDER BY id LIMIT 1;
 BEGIN
  UPDATE pg_temp.transfer_city_target SET city_name=city_name||' [synthetic destination mismatch]' WHERE id=picked;
  SELECT count(*) INTO differing
  FROM pg_temp.transfer_city_envelope e JOIN pg_temp.transfer_city_target t USING(id)
  WHERE e.record IS DISTINCT FROM jsonb_build_object(
   'id',t.id,'country_code',t.country_code,'city_name',t.city_name,'status',t.status,
   'payload',t.payload,'research_evidence',t.research_evidence,'priority',t.priority,
   'seed_qid',t.seed_qid,'created_at',t.created_at,'updated_at',t.updated_at);
  IF differing<>1 THEN RAISE EXCEPTION 'Expected exactly one synthetic destination mismatch'; END IF;
  RAISE EXCEPTION USING ERRCODE='P7001',MESSAGE='IMPORT_DIVERGENT_ID_REQUIRES_RECONCILIATION';
 EXCEPTION WHEN SQLSTATE 'P7001' THEN
  rejected:=true;
 END;
 -- The exception rolls the synthetic update back. The normal row/card check below
 -- independently verifies that the target is again identical to the envelope.
 INSERT INTO pg_temp.transfer_city_collision_result VALUES(rejected,differing);
END $collision$;

-- Rebuild the live view against the clone. Fail closed if its SQL dependency
-- changes. Using the source's actual view definition avoids a second algorithm.
DO $$
DECLARE definition text; replaced text;
BEGIN
 SELECT pg_get_viewdef('public.smart_catalog_progressive_cards_v1'::regclass,true) INTO definition;
 replaced := regexp_replace(definition,'\m(public\.)?smart_catalog_cities\M','pg_temp.transfer_city_target','g');
 IF replaced=definition OR (length(definition)-length(regexp_replace(definition,'\m(public\.)?smart_catalog_cities\M','','g')))>length('public.smart_catalog_cities') THEN
  RAISE EXCEPTION 'Unexpected projection dependency; review rehearsal before running';
 END IF;
 EXECUTE 'CREATE TEMP VIEW transfer_city_projection WITH (security_invoker=true) AS '||replaced;
END $$;
REVOKE ALL ON pg_temp.transfer_city_projection FROM PUBLIC,anon,authenticated;

-- Compare full row contents without exposing payload or card contents.
CREATE TEMP TABLE transfer_city_result ON COMMIT DROP AS
WITH restored AS (
 SELECT id,jsonb_build_object('id',id,'country_code',country_code,'city_name',city_name,'status',status,'payload',payload,'research_evidence',research_evidence,'priority',priority,'seed_qid',seed_qid,'created_at',created_at,'updated_at',updated_at) record
 FROM pg_temp.transfer_city_target
), row_check AS (
 SELECT count(*) FILTER(WHERE e.id IS NULL OR r.id IS NULL OR e.record IS DISTINCT FROM r.record) mismatches
 FROM pg_temp.transfer_city_envelope e FULL JOIN restored r USING(id)
), source_cards AS MATERIALIZED (SELECT city_id,source_qid,source_updated_at,source_order,card FROM public.smart_catalog_progressive_cards_v1), target_cards AS MATERIALIZED (SELECT city_id,source_qid,source_updated_at,source_order,card FROM pg_temp.transfer_city_projection), card_check AS (
 SELECT count(*) FILTER(WHERE s.city_id IS NULL OR t.city_id IS NULL OR (s.source_updated_at,s.source_order,s.card) IS DISTINCT FROM (t.source_updated_at,t.source_order,t.card)) mismatches
 FROM source_cards s FULL JOIN target_cards t USING(city_id,source_qid)
)
SELECT (SELECT count(*) FROM pg_temp.transfer_city_envelope) source_cities,
 (SELECT count(*) FROM pg_temp.transfer_city_target) target_cities,
 (SELECT mismatches FROM row_check) row_mismatches,
 (SELECT count(*) FROM source_cards) source_cards,
 (SELECT count(*) FROM target_cards) target_cards,
 (SELECT mismatches FROM card_check) card_mismatches,
 (SELECT count(*)-count(DISTINCT(city_id,source_qid)) FROM target_cards) duplicate_cards,
 (SELECT inserted FROM pg_temp.transfer_city_retry) reimport_inserts,
 (SELECT rejected FROM pg_temp.transfer_city_collision_result) divergent_collision_rejected,
 (SELECT differing_rows FROM pg_temp.transfer_city_collision_result) divergent_collision_rows,
 (SELECT count(*) FROM pg_temp.transfer_city_target WHERE lease_id IS NOT NULL OR lease_until IS NOT NULL OR retry_after IS NOT NULL OR attempt_count<>0) copied_operational_state,
 (SELECT relrowsecurity FROM pg_class WHERE oid='pg_temp.transfer_city_target'::regclass) clone_rls,
 (SELECT count(*) FROM (VALUES('anon'),('authenticated')) u(role_name) CROSS JOIN (VALUES('SELECT'),('INSERT'),('UPDATE'),('DELETE')) p(privilege) WHERE has_table_privilege(u.role_name,'pg_temp.transfer_city_target',p.privilege) OR has_table_privilege(u.role_name,'pg_temp.transfer_city_projection',p.privilege)) client_grants;

DO $$
DECLARE r record;
BEGIN
 SELECT * INTO r FROM pg_temp.transfer_city_result;
 IF r.source_cities=0 OR r.source_cards=0 OR r.source_cities<>r.target_cities OR r.source_cards<>r.target_cards OR r.row_mismatches<>0 OR r.card_mismatches<>0 OR r.duplicate_cards<>0 OR r.reimport_inserts<>0 OR NOT r.divergent_collision_rejected OR r.divergent_collision_rows<>1 OR r.copied_operational_state<>0 OR NOT r.clone_rls OR r.client_grants<>0 THEN
  RAISE EXCEPTION 'Catalogue city projection rehearsal failed: %',row_to_json(r);
 END IF;
END $$;
SELECT jsonb_build_object('gate','city_projection_roundtrip_qa_only','result',to_jsonb(r)) FROM pg_temp.transfer_city_result r;
ROLLBACK;
