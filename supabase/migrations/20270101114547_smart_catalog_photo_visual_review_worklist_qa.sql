-- QA read-only visual review worklist; never grants rights or approves photos.
create view public.smart_catalog_photo_visual_review_qa with (security_invoker=true) as
with eligible as (
 select q.city_id,q.item_id,v.source_qid,q.subject,c.country_code,c.priority city_priority,
 x.item->>'file' file_name,x.item->>'source' source_url,x.item->>'thumbUrl' thumb_url,
 x.item->>'license' license,x.item->>'licenseUrl' license_url,
 a.val->>'authorNormalized' author,a.val->>'mediaId' media_id,a.val->>'method' identity_method,
 a.val->>'priority' evidence_priority,a.val->>'checkedOn' evidence_checked_on,
 case a.val->>'priority' when 'high' then 1 when 'medium' then 2 else 3 end evidence_rank
 from public.smart_catalog_photo_queue q
 join public.smart_catalog_cities c on c.id=q.city_id
 join public.smart_catalog_progressive_cards_v1 v on v.city_id=q.city_id and lower(v.source_qid)=q.item_id
 cross join lateral jsonb_array_elements(case when jsonb_typeof(q.evidence->'candidates')='array' then q.evidence->'candidates' else '[]'::jsonb end) x(item)
 cross join lateral (select x.item->'validation' val) a
 where q.status='quality_review' and q.evidence->>'reason'='exact_identity_candidates'
 and q.item_id~'^q[1-9][0-9]*$' and (c.seed_qid is null or c.payload->>'cityQid'=c.seed_qid)
 and a.val->>'version'='2' and a.val->>'status'='source_supported'
 and a.val->>'qid'=v.source_qid and a.val->>'identitySource'='https://www.wikidata.org/wiki/'||v.source_qid
 and a.val->>'method' in ('wikidata_p18_exact_file','commons_depicts_exact_qid')
 and a.val->>'mediaId'~'^M[1-9][0-9]*$'
 and a.val->>'priority' in ('high','medium','standard')
 and a.val->>'restrictions'='false' and a.val->>'conflictingAttribution'='false'
 and a.val->>'visualReview'='required' and a.val->>'readyForPublication'='false'
 and char_length(btrim(a.val->>'authorNormalized')) between 1 and 250
 and a.val->>'authorNormalized' !~ '[<>[:cntrl:]]'
 and char_length(x.item->>'file') between 1 and 240 and x.item->>'file' ~* '\.jpe?g$'
 and x.item->>'file' !~ '[<>|[:cntrl:]]'
 and x.item->>'source' like 'https://commons.wikimedia.org/wiki/File:%'
 and (x.item->>'thumbUrl' like 'https://upload.wikimedia.org/wikipedia/commons/thumb/%' or x.item->>'thumbUrl' like 'https://thumb.wikimedia.org/wikipedia/commons/thumb/%')
 and x.item->>'thumbWidth' ~ '^(3[3-9][0-9]|4[0-7][0-9]|480)$'
 and x.item->>'licenseUrl'=case x.item->>'license'
  when 'CC0 1.0' then 'https://creativecommons.org/publicdomain/zero/1.0/'
  when 'CC BY 4.0' then 'https://creativecommons.org/licenses/by/4.0/'
  when 'CC BY-SA 4.0' then 'https://creativecommons.org/licenses/by-sa/4.0/'
  when 'CC BY-SA 3.0' then 'https://creativecommons.org/licenses/by-sa/3.0/' end
), ranked as (
 select *,row_number() over(partition by city_id,item_id order by evidence_rank,media_id,file_name) candidate_rank from eligible
)
select city_id,item_id,source_qid,subject,country_code,city_priority,file_name,source_url,thumb_url,license,license_url,author,media_id,identity_method,evidence_priority,evidence_checked_on,
 'visual_review_required'::text review_state,false photo_approved,false publication_authorized
 from ranked where candidate_rank=1;
revoke all on public.smart_catalog_photo_visual_review_qa from public,anon,authenticated;
grant select on public.smart_catalog_photo_visual_review_qa to service_role;
do $guard$
begin
 if has_table_privilege('anon','public.smart_catalog_photo_visual_review_qa','select')
 or has_table_privilege('authenticated','public.smart_catalog_photo_visual_review_qa','select')
 or not has_table_privilege('service_role','public.smart_catalog_photo_visual_review_qa','select')
 or exists(select 1 from public.smart_catalog_photo_visual_review_qa where photo_approved or publication_authorized)
 then raise exception 'unexpected_photo_worklist_access_or_approval'; end if;
end $guard$;
