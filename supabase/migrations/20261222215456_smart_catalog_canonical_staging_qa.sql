-- QA only: bounded canonical pilot, no public publishing path.
create table public.smart_catalog_staged_photo_asset_qa (
 sha256 text primary key check(sha256 ~ '^[a-f0-9]{64}$'),
 source_qid text not null,
 media_id text not null unique,
 observed_day date not null,
 width int not null check(width between 1 and 480),
 height int not null check(height between 1 and 480),
 byte_size int not null check(byte_size between 1 and 60000),
 source_thumb text not null check(source_thumb like 'https://thumb.wikimedia.org/%' or source_thumb like 'https://upload.wikimedia.org/%'),
 review_method text not null check(review_method='human_equivalent_visual_inspection'),
 review_note text not null,
 checked_at timestamptz not null default now(),
 state text not null default 'visual_reviewed' check(state in ('visual_reviewed','stored_private')),
 object_key text generated always as ('sha256/'||sha256||'.webp') stored,
 foreign key(source_qid,media_id,observed_day) references public.smart_catalog_draft_photo_observations(source_qid,media_id,observed_day)
);
alter table public.smart_catalog_staged_photo_asset_qa enable row level security;
revoke all on public.smart_catalog_staged_photo_asset_qa from public,anon,authenticated;
grant select,insert,update on public.smart_catalog_staged_photo_asset_qa to service_role;
create table public.smart_catalog_canonical_staging_qa (
 source_qid text primary key check(source_qid ~ '^Q[1-9][0-9]*$'),
 active_slot smallint not null unique check(active_slot between 1 and 3),
 city_id text not null references public.smart_catalog_cities(id),
 card_id text not null check(card_id=lower(source_qid)),
 shared_fields jsonb not null check(jsonb_typeof(shared_fields)='object' and not(shared_fields ?| array['translations','description','labelByLanguage','photo'])),
 translations jsonb not null check(jsonb_typeof(translations)='object'),
 source_review jsonb not null default '{}'::jsonb check(jsonb_typeof(source_review)='object'),
 photo_sha256 text references public.smart_catalog_staged_photo_asset_qa(sha256),
 created_at timestamptz not null default now(),
 publication_authorized boolean not null default false check(not publication_authorized)
);
alter table public.smart_catalog_canonical_staging_qa enable row level security;
revoke all on public.smart_catalog_canonical_staging_qa from public,anon,authenticated;
grant select,insert,update on public.smart_catalog_canonical_staging_qa to service_role;
-- One candidate enters a unique slot. No update on retry: do not overwrite editorial evidence.
create function public.smart_catalog_stage_card_qa(p_city_id text,p_qid text,p_slot smallint)
returns jsonb language plpgsql security invoker set search_path='' as $fn$
declare d jsonb; n integer; texts jsonb; result jsonb;
begin
 if p_slot not between 1 and 3 or p_qid !~ '^Q[1-9][0-9]*$' then raise exception 'invalid_slot_or_qid'; end if;
 select count(*),(jsonb_agg(x.item->'cardDraft')->0) into n,d
 from public.smart_catalog_cities c cross join lateral jsonb_array_elements(case when jsonb_typeof(c.payload->'candidates')='array' then c.payload->'candidates' else '[]'::jsonb end) x(item)
 where c.id=p_city_id and c.status='review' and x.item->>'qid'=p_qid and x.item->'cardDraft'->>'id'=lower(p_qid)
 and x.item->'cardDraft'->'planningDraft'->'identity'->>'qid'=p_qid
 and x.item->'cardDraft'->'planningDraft'->'identity'->>'locationStatus'='source_supported';
 if n<>1 then raise exception 'candidate_identity_not_unique'; end if;
 select jsonb_object_agg(lang,jsonb_build_object('name',d->'labelByLanguage'->>lang,'description',d->'description'->>lang,'name_evidence',coalesce(d->'sourceEvidence'->'languageEvidence'->lang->>'name','missing'),'description_evidence',coalesce(d->'sourceEvidence'->'languageEvidence'->lang->>'description','missing'),'validated',false)) into texts
 from public.smart_catalog_worker_control c cross join lateral unnest(c.catalog_languages) lang where c.id;
 insert into public.smart_catalog_canonical_staging_qa(source_qid,active_slot,city_id,card_id,shared_fields,translations) values(p_qid,p_slot,p_city_id,lower(p_qid),
 jsonb_build_object('identity',d->'planningDraft'->'identity','coordinates',d->'coordinates','category_hints',d->'categories','taxonomy_version',d->'taxonomyVersion','official_website',d->'officialWebsite','visit_estimate',d->'planningDraft'->'visitMinutesEstimate','initial_review_gaps',d->'quality'->'planningGaps'),coalesce(texts,'{}'::jsonb))
 on conflict(source_qid) do nothing;
 select jsonb_build_object('source_qid',source_qid,'active_slot',active_slot,'publication_authorized',publication_authorized) into result from public.smart_catalog_canonical_staging_qa where source_qid=p_qid;
 return result;
end
$fn$;
revoke all on function public.smart_catalog_stage_card_qa(text,text,smallint) from public,anon,authenticated;
grant execute on function public.smart_catalog_stage_card_qa(text,text,smallint) to service_role;
-- Dynamic registry and live source/asset references; nothing is published from this view.
create view public.smart_catalog_canonical_staging_audit_qa with (security_invoker=true) as
select s.source_qid,s.active_slot,s.city_id,s.card_id,s.created_at,s.shared_fields,s.translations,s.source_review,s.publication_authorized,
 a.sha256,a.media_id,a.object_key,a.state as photo_asset_state,
 p.evidence->>'author' as photo_author,p.evidence->>'license' as photo_license,p.evidence->>'licenseUrl' as photo_license_url,p.evidence->>'source' as photo_source,
 (select jsonb_agg(jsonb_build_object('language',lang,'state',case when nullif(s.translations->lang->>'name','') is null or nullif(s.translations->lang->>'description','') is null then 'missing'
 when s.translations->lang->>'validated'='true' then 'validated'
 when s.translations->lang->>'description_evidence'='type_template' or s.translations->lang->>'name_evidence'='canonical_name_fallback' then 'template_or_fallback'
 when s.translations->lang->>'description_evidence'='source' and s.translations->lang->>'name_evidence'='source' then 'source_unvalidated'
 else 'needs_review' end) order by lang) from public.smart_catalog_worker_control w cross join lateral unnest(w.catalog_languages) lang where w.id) language_coverage,
 (select jsonb_agg(jsonb_build_object('adapter',o.adapter,'source',o.source_url,'observed_day',o.observed_day,'valid_until',o.valid_until,'current',o.valid_until>now(),'fields',o.evidence->'fields') order by o.checked_at desc)
 from public.smart_catalog_official_source_observations o where o.source_qid=s.source_qid and o.city_id=s.city_id and o.card_id=s.card_id and o.state='source_evidence') official_observations
from public.smart_catalog_canonical_staging_qa s
left join public.smart_catalog_staged_photo_asset_qa a on a.sha256=s.photo_sha256 and a.source_qid=s.source_qid
left join public.smart_catalog_draft_photo_observations p on p.source_qid=a.source_qid and p.media_id=a.media_id and p.observed_day=a.observed_day;
revoke all on public.smart_catalog_canonical_staging_audit_qa from public,anon,authenticated;
grant select on public.smart_catalog_canonical_staging_audit_qa to service_role;
