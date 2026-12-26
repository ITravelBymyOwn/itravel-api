-- Privileged, bounded QA expansion lane. Separate from user-priority enqueue.
alter table public.smart_catalog_cities add column if not exists seed_qid text;
create unique index if not exists smart_catalog_cities_seed_qid_idx
 on public.smart_catalog_cities(seed_qid) where seed_qid is not null;
create index if not exists smart_catalog_cities_payload_qid_idx
 on public.smart_catalog_cities((payload->>'cityQid')) where payload->>'cityQid' is not null;

create or replace function public.smart_catalog_seed_global_qa(p_candidates jsonb,p_dry_run boolean default true)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare available integer; today_count integer; capacity integer; max_priority integer; accepted integer; inserted integer:=0; picked jsonb;
begin
 if p_candidates is null or jsonb_typeof(p_candidates)<>'array' or p_dry_run is null then
 return jsonb_build_object('status','invalid_batch'); end if;
 if jsonb_array_length(p_candidates)>160 or octet_length(p_candidates::text)>100000 then
 return jsonb_build_object('status','invalid_batch'); end if;
 -- Shared lock with the existing user enqueue; no elevation of user priority.
 perform pg_catalog.pg_advisory_xact_lock(51408193);
 select count(*) into available from public.smart_catalog_cities
 where status='queued' and attempt_count<3 and coalesce(retry_after,now())<=now();
 select count(*) into today_count from public.smart_catalog_cities
 where seed_qid is not null and created_at>=date_trunc('day',now() at time zone 'UTC') at time zone 'UTC';
 capacity:=greatest(0,least(450-available,160-today_count));
 select greatest(1000,coalesce(max(priority),0)) into max_priority from public.smart_catalog_cities;
 with raw as (
 select x.item->>'id' id,x.item->>'country_code' country_code,btrim(x.item->>'city_name') city_name,
 x.item->>'qid' qid,x.item->>'source' source,x.ord,
 regexp_replace(lower(normalize(btrim(x.item->>'city_name'),NFC)),'[^[:alnum:]]','','g') norm
 from jsonb_array_elements(p_candidates) with ordinality x(item,ord)
 where jsonb_typeof(x.item)='object'
 ), eligible as (
 select r.*,row_number() over(partition by r.qid order by r.ord) qr,
 row_number() over(partition by r.id order by r.ord) ir,
 row_number() over(partition by r.country_code,r.norm order by r.ord) nr
 from raw r where r.country_code~'^[A-Z]{2}$' and r.id~'^[A-Z]{2}-[a-z0-9-]{1,120}$'
 and left(r.id,2)=r.country_code and char_length(r.city_name) between 1 and 120 and r.city_name !~ '[<>[:cntrl:]]'
 and r.norm<>'' and r.qid~'^Q[1-9][0-9]*$' and r.source='https://www.wikidata.org/wiki/'||r.qid
 and not exists(select 1 from public.smart_catalog_cities c where c.id=r.id or c.seed_qid=r.qid or c.payload->>'cityQid'=r.qid
 or (c.country_code=r.country_code and regexp_replace(lower(normalize(btrim(c.city_name),NFC)),'[^[:alnum:]]','','g')=r.norm))
 ), ranked as (
 select e.*, row_number() over(partition by country_code order by ord) country_rank
 from eligible e where qr=1 and ir=1 and nr=1
 ), selected as (
 select id,country_code,city_name,qid,row_number() over(order by country_rank,ord,id) rank
 from ranked order by country_rank,ord,id limit capacity
 )
 select (select count(*) from ranked),coalesce(jsonb_agg(to_jsonb(selected) order by rank),'[]'::jsonb) into accepted,picked from selected;
 if not p_dry_run then
 insert into public.smart_catalog_cities(id,country_code,city_name,seed_qid,priority)
 select x.id,x.country_code,x.city_name,x.qid,max_priority+x.rank
 from jsonb_to_recordset(picked) x(id text,country_code text,city_name text,qid text,rank integer)
 on conflict do nothing;
 get diagnostics inserted=row_count;
 end if;
 return jsonb_build_object('status',case when p_dry_run then 'dry_run' else 'completed' end,
 'eligible_before',available,'target',450,'daily_seed_cap',160,'seeded_today_before',today_count,'valid_unique',accepted,
 'selected',jsonb_array_length(picked),'inserted',inserted,'eligible_after_estimate',available+inserted);
end $$;
revoke all on function public.smart_catalog_seed_global_qa(jsonb,boolean) from public,anon,authenticated,service_role;
