-- Tighten QA checks and add only absent language entries from the current registry.
alter table public.smart_catalog_staged_photo_asset_qa drop constraint smart_catalog_staged_photo_asset_qa_review_method_check;
update public.smart_catalog_staged_photo_asset_qa set review_method='assistant_visual_inspection' where review_method='human_equivalent_visual_inspection';
alter table public.smart_catalog_staged_photo_asset_qa add constraint smart_catalog_staged_photo_asset_qa_review_method_check check(review_method='assistant_visual_inspection');
alter table public.smart_catalog_staged_photo_asset_qa add constraint smart_catalog_staged_photo_asset_qa_sha_qid_unique unique(sha256,source_qid);
alter table public.smart_catalog_canonical_staging_qa add constraint smart_catalog_canonical_staging_qa_photo_identity_fk foreign key(photo_sha256,source_qid) references public.smart_catalog_staged_photo_asset_qa(sha256,source_qid);
create function public.smart_catalog_stage_refresh_languages_qa(p_qid text)
returns jsonb language plpgsql security invoker set search_path='' as $fn$
declare s public.smart_catalog_canonical_staging_qa%rowtype; d jsonb; n integer; additions jsonb;
begin
 select * into s from public.smart_catalog_canonical_staging_qa where source_qid=p_qid for update;
 if not found then raise exception 'no_staged_card'; end if;
 select count(*),jsonb_agg(x.item->'cardDraft')->0 into n,d
 from public.smart_catalog_cities c cross join lateral jsonb_array_elements(case when jsonb_typeof(c.payload->'candidates')='array' then c.payload->'candidates' else '[]'::jsonb end) x(item)
 where c.id=s.city_id and c.status='review' and x.item->>'qid'=p_qid and x.item->'cardDraft'->>'id'=s.card_id and x.item->'cardDraft'->'planningDraft'->'identity'->>'qid'=p_qid and x.item->'cardDraft'->'planningDraft'->'identity'->>'locationStatus'='source_supported';
 if n<>1 then raise exception 'candidate_identity_not_unique'; end if;
 select coalesce(jsonb_object_agg(lang,jsonb_build_object('name',d->'labelByLanguage'->>lang,'description',d->'description'->>lang,'name_evidence',coalesce(d->'sourceEvidence'->'languageEvidence'->lang->>'name','missing'),'description_evidence',coalesce(d->'sourceEvidence'->'languageEvidence'->lang->>'description','missing'),'validated',false)),'{}'::jsonb) into additions
 from public.smart_catalog_worker_control c cross join lateral unnest(c.catalog_languages) lang where c.id
 and not(s.translations ? lang) and nullif(d->'labelByLanguage'->>lang,'') is not null and nullif(d->'description'->>lang,'') is not null;
 if additions<>'{}'::jsonb then update public.smart_catalog_canonical_staging_qa set translations=translations||additions where source_qid=p_qid; end if;
 return jsonb_build_object('source_qid',p_qid,'added_languages',(select coalesce(jsonb_agg(k),'[]'::jsonb) from jsonb_object_keys(additions) k),'photo_sha256',s.photo_sha256,'publication_authorized',false);
end
$fn$;
revoke all on function public.smart_catalog_stage_refresh_languages_qa(text) from public,anon,authenticated;
grant execute on function public.smart_catalog_stage_refresh_languages_qa(text) to service_role;
