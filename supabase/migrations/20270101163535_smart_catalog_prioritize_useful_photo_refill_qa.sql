do $guard$ begin
 if not exists(select 1 from pg_proc where oid='public.smart_catalog_refill_draft_photo_qa(text)'::regprocedure and md5(prosrc)='4b7e3844aa22f506b2d9c77b867fcdf8' and not prosecdef) then raise exception 'unexpected_photo_refill_version'; end if;
end $guard$;
-- QA: prioritize already useful source-backed cards and existing photo metadata.
-- Preserve current eligibility, identity, authorization, pending caps and review gates.
-- A metadata signal is a rank only, never license/subject/visual approval.
create or replace function public.smart_catalog_refill_draft_photo_qa(p_token text) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare cfg public.smart_catalog_worker_control%rowtype; pending_count integer; batch_size integer; inserted_count integer;
begin
 if p_token is null or length(p_token)<>72 then return jsonb_build_object('status','unauthorized'); end if;
 select * into cfg from public.smart_catalog_worker_control where id=true for update;
 if not found or cfg.token_hash<>encode(sha256(convert_to(p_token,'UTF8')),'hex') then return jsonb_build_object('status','unauthorized'); end if;
 select count(*) into pending_count from public.smart_catalog_photo_queue where status='pending';
 batch_size:=least(4,8-pending_count);
 if batch_size<=0 then return jsonb_build_object('status','queue_full','enqueued',0,'pending_before',pending_count); end if;
 WITH raw AS (
 select c.id city_id,c.country_code,c.priority,x.item->>'qid' qid,lower(x.item->>'qid') item_id,btrim(x.item->'labels'->>'en') subject,
 x.item, c.payload, x.ordinality source_order, count(*) over(partition by c.id,x.item->>'qid') identity_count
 from public.smart_catalog_cities c
 cross join lateral jsonb_array_elements(case when jsonb_typeof(c.payload->'candidates')='array' then c.payload->'candidates' else '[]'::jsonb end) with ordinality x(item,ordinality)
 where c.status='review' and c.payload->>'status'='review' and c.payload->>'approvedAt' is null and c.payload->>'reviewedAt' is null
 and (c.seed_qid is null or c.payload->>'cityQid'=c.seed_qid)
 and c.payload->>'cityQid' ~ '^Q[1-9][0-9]*$' and c.payload->>'countryQid' ~ '^Q[1-9][0-9]*$'
), eligible AS (
 select distinct on (r.item_id) r.city_id,r.country_code,r.priority,r.qid,r.item_id,r.subject,r.source_order,
 case when r.priority=0 then 0 else 1 end demand_rank,
 case when exists(select 1 from jsonb_each(case when jsonb_typeof(r.item->'descriptions')='object' then r.item->'descriptions' else '{}'::jsonb end) d where jsonb_typeof(d.value)='string' and nullif(btrim(d.value#>>'{}'),'') is not null) then 0 else 1 end text_rank,
 case when nullif(r.item->>'photoCandidate','') is not null and nullif(r.item#>>'{photoEvidence,licenseUrl}','') is not null and nullif(r.item#>>'{photoEvidence,authorMetadata}','') is not null then 0
 when nullif(r.item->>'photoCandidate','') is not null then 1 else 2 end photo_rank
 from raw r cross join lateral (select r.item->'cardDraft' d) a
 where r.identity_count=1 and r.item->>'qid'=r.qid and r.qid ~ '^Q[1-9][0-9]*$'
 and r.item->>'status'='review' and a.d->>'status'='review'
 and r.item->>'approvedAt' is null and a.d->>'approvedAt' is null
 and r.item->>'source'='https://www.wikidata.org/wiki/'||r.qid and a.d->>'id'=r.item_id
 and a.d->'quality'->>'location'='source_supported'
 and a.d->'planningDraft'->>'routeEligibility'='review_candidate'
 and a.d->'planningDraft'->'identity'->>'qid'=r.qid
 and a.d->'planningDraft'->'identity'->>'cityQid'=r.payload->>'cityQid'
 and a.d->'sourceEvidence'->'countryQids'=jsonb_build_array(r.payload->>'countryQid')
 and coalesce(a.d#>'{operationalEvidence,fields,dissolutionOrDemolition,claims}','[]'::jsonb)='[]'::jsonb
 and char_length(r.subject) between 1 and 120 and r.subject !~ '[<>[:cntrl:]]'
 and not exists(select 1 from public.smart_catalog_photo_queue q where q.item_id=r.item_id)
 order by r.item_id,r.priority,r.source_order,r.city_id
), ranked AS (
 select *,row_number() over(partition by demand_rank,text_rank,photo_rank,country_code order by city_rank,source_order,priority,city_id,item_id) country_rank
 from (select *,row_number() over(partition by demand_rank,text_rank,photo_rank,city_id order by source_order,item_id) city_rank from eligible) a
)
 insert into public.smart_catalog_photo_queue(city_id,item_id,subject,source_url,status,attempts,evidence,updated_at)
 select city_id,item_id,subject,'https://www.wikidata.org/wiki/'||qid,'pending',0,jsonb_build_object('origin','draft_catalog_refill_v1','identity',qid,'publicationAuthorized',false),now()
 from ranked order by demand_rank,text_rank,photo_rank,country_rank,city_rank,source_order,priority,city_id,item_id limit batch_size
 on conflict(city_id,item_id) do nothing;
 get diagnostics inserted_count=row_count;
 return jsonb_build_object('status',case when inserted_count>0 then 'refilled' else 'no_eligible' end,'enqueued',inserted_count,'pending_before',pending_count,'max_pending',8);
end $$;
revoke all on function public.smart_catalog_refill_draft_photo_qa(text) from public,anon,authenticated;
grant execute on function public.smart_catalog_refill_draft_photo_qa(text) to service_role;

do $guard$ begin
 if has_function_privilege('anon','public.smart_catalog_refill_draft_photo_qa(text)','EXECUTE') or has_function_privilege('authenticated','public.smart_catalog_refill_draft_photo_qa(text)','EXECUTE') or not has_function_privilege('service_role','public.smart_catalog_refill_draft_photo_qa(text)','EXECUTE') then raise exception 'unexpected_photo_refill_acl'; end if;
 if public.smart_catalog_refill_draft_photo_qa(null) <> '{"status":"unauthorized"}'::jsonb then raise exception 'unexpected_photo_refill_unauthorized'; end if;
end $guard$;
