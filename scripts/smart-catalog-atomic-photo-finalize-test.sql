-- QA rollback-only integration test. All mutations inside a subtransaction that is deliberately rolled back.
do $test$
declare a public.smart_catalog_staged_photo_asset_qa%rowtype;
 c public.smart_catalog_canonical_staging_qa%rowtype;
 o public.smart_catalog_draft_photo_observations%rowtype;
 r jsonb; original_a jsonb; original_c jsonb; n integer:=0;
begin
 select aa.* into strict a from public.smart_catalog_staged_photo_asset_qa aa join public.smart_catalog_canonical_staging_qa cc on cc.photo_sha256=aa.sha256 where aa.state='stored_private' limit 1;
 select * into strict c from public.smart_catalog_canonical_staging_qa where source_qid=a.source_qid;
 select * into strict o from public.smart_catalog_draft_photo_observations where source_qid=a.source_qid and media_id=a.media_id and observed_day=a.observed_day;
 original_a:=to_jsonb(a); original_c:=to_jsonb(c);
 r:=public.smart_catalog_finalize_staged_photo_qa(to_jsonb(a),to_jsonb(c),to_jsonb(o));
 if r->>'asset_changed' <> 'false' or r->>'card_changed' <> 'false' or r->>'ok'<>'true' then raise exception 'test_noop_failed'; end if; n:=n+1;
 begin perform public.smart_catalog_finalize_staged_photo_qa(to_jsonb(a),to_jsonb(c),to_jsonb(o)||'{"city_id":"not-matching"}'::jsonb);
 raise exception 'test_observation_not_rejected'; exception when others then if sqlerrm<>'observation_changed' then raise; end if; end; n:=n+1;
 begin perform public.smart_catalog_finalize_staged_photo_qa(to_jsonb(a)||'{"review_note":"changed"}'::jsonb,to_jsonb(c),to_jsonb(o));
 raise exception 'test_asset_not_rejected'; exception when others then if sqlerrm<>'asset_changed' then raise; end if; end; n:=n+1;
 begin perform public.smart_catalog_finalize_staged_photo_qa(to_jsonb(a),to_jsonb(c)||'{"city_id":"not-matching"}'::jsonb,to_jsonb(o));
 raise exception 'test_card_not_rejected'; exception when others then if sqlerrm<>'card_changed' then raise; end if; end; n:=n+1;
 begin perform public.smart_catalog_finalize_staged_photo_qa(to_jsonb(a),to_jsonb(c)||'{"publication_authorized":true}'::jsonb,to_jsonb(o));
 raise exception 'test_publication_not_rejected'; exception when others then if sqlerrm<>'invalid_snapshot' then raise; end if; end; n:=n+1;
 begin
  update public.smart_catalog_canonical_staging_qa set photo_sha256=null where source_qid=a.source_qid;
  update public.smart_catalog_staged_photo_asset_qa set state='visual_reviewed' where sha256=a.sha256;
  select * into strict a from public.smart_catalog_staged_photo_asset_qa where sha256=a.sha256;
  select * into strict c from public.smart_catalog_canonical_staging_qa where source_qid=a.source_qid;
  r:=public.smart_catalog_finalize_staged_photo_qa(to_jsonb(a),to_jsonb(c),to_jsonb(o));
  if r->>'asset_changed'<>'true' or r->>'card_changed'<>'true' then raise exception 'test_atomic_link_failed'; end if; n:=n+1;
  r:=public.smart_catalog_finalize_staged_photo_qa(to_jsonb(a),to_jsonb(c),to_jsonb(o));
  if r->>'asset_changed'<>'false' or r->>'card_changed'<>'false' then raise exception 'test_stale_retry_failed'; end if; n:=n+1;
  update public.smart_catalog_canonical_staging_qa set photo_sha256=null where source_qid=a.source_qid;
  select * into strict a from public.smart_catalog_staged_photo_asset_qa where sha256=a.sha256;
  select * into strict c from public.smart_catalog_canonical_staging_qa where source_qid=a.source_qid;
  r:=public.smart_catalog_finalize_staged_photo_qa(to_jsonb(a),to_jsonb(c),to_jsonb(o));
  if r->>'asset_changed'<>'false' or r->>'card_changed'<>'true' then raise exception 'test_recovery_failed'; end if; n:=n+1;
  raise exception 'intentional_rollback';
 exception when others then if sqlerrm<>'intentional_rollback' then raise; end if; end;
 if (select to_jsonb(aa) from public.smart_catalog_staged_photo_asset_qa aa where aa.sha256=original_a->>'sha256') is distinct from original_a
 or (select to_jsonb(cc) from public.smart_catalog_canonical_staging_qa cc where cc.source_qid=original_c->>'source_qid') is distinct from original_c then raise exception 'test_rollback_failed'; end if; n:=n+1;
 if n<>9 then raise exception 'test_count_failed'; end if;
end $test$;
select 9 passed, has_function_privilege('anon','public.smart_catalog_finalize_staged_photo_qa(jsonb,jsonb,jsonb)','execute') anon_execute,
has_function_privilege('authenticated','public.smart_catalog_finalize_staged_photo_qa(jsonb,jsonb,jsonb)','execute') authenticated_execute,
has_function_privilege('service_role','public.smart_catalog_finalize_staged_photo_qa(jsonb,jsonb,jsonb)','execute') service_execute;