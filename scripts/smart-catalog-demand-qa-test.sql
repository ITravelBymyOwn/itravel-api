begin;
do $permissions$
begin
  if exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname in ('smart_catalog_demand_cache','smart_catalog_demand_items') and not c.relrowsecurity) then raise exception 'RLS missing'; end if;
  if has_table_privilege('anon','public.smart_catalog_demand_cache','SELECT') or has_table_privilege('authenticated','public.smart_catalog_demand_items','SELECT') or has_table_privilege('anon','public.smart_catalog_demand_items','INSERT') or has_table_privilege('authenticated','public.smart_catalog_demand_cache','INSERT')
   or has_function_privilege('anon','public.smart_catalog_demand_reserve(text,text,text)','EXECUTE') or has_function_privilege('authenticated','public.smart_catalog_demand_finish(text,text,uuid,jsonb)','EXECUTE') then raise exception 'Client permissions leak'; end if;
end $permissions$;
set local role service_role;
do $test$
declare city text; cityq text; countryq text; ids text[]; a jsonb; b jsonb; item jsonb; result jsonb; lease uuid; key1 text:=repeat('a',64); key2 text:=repeat('b',64); key3 text:=repeat('c',64); ci text; k int; i int:=0;
begin
  select id,payload->>'cityQid',payload->>'countryQid' into strict city,cityq,countryq from public.smart_catalog_cities
    where status='review' and payload->>'cityQid'~'^Q[1-9][0-9]*$' and payload->>'countryQid'~'^Q[1-9][0-9]*$' and (seed_qid is null or seed_qid=payload->>'cityQid') order by id limit 1;
  select array_agg(id order by id) into ids from (select id from public.smart_catalog_cities where id<>city order by id limit 8) x;
  if cardinality(ids)<>8 then raise exception 'Insufficient QA fixture cities'; end if;
  a:=public.smart_catalog_demand_reserve(city,key1,'place');
  if a->>'status'<>'reserved' then raise exception 'initial reserve: %',a; end if;
  lease:=(a->>'lease')::uuid;
  if public.smart_catalog_demand_reserve(city,key1,'place')->>'status'<>'pending' then raise exception 'duplicate pending'; end if;
  if public.smart_catalog_demand_finish(city,key1,gen_random_uuid(),'{"status":"no_candidates","candidates":[]}'::jsonb)<>'stale' then raise exception 'stale lease'; end if;
  if public.smart_catalog_demand_finish(city,key1,lease,'{"status":"research_ready","candidates":{}}'::jsonb)<>'invalid' then raise exception 'wrong candidate type'; end if;
  -- Synthetic candidate solely within this rolled-back transaction. Never publish or persist.
  item:=jsonb_build_object('qid','Q900000001','source','https://www.wikidata.org/wiki/Q900000001','status','review','cardDraft',jsonb_build_object('id','q900000001','status','review','sourceEvidence',jsonb_build_object('administrativeQids',jsonb_build_array(cityq),'countryQids',jsonb_build_array(countryq)),'quality',jsonb_build_object('readyForPublication',false),'planningDraft',jsonb_build_object('usableForLiveItinerary',false,'identity',jsonb_build_object('namespace','wikidata','qid','Q900000001','source','https://www.wikidata.org/wiki/Q900000001','cityQid',cityq,'countryQid',countryq,'locationStatus','source_supported'))));
  result:=jsonb_build_object('status','research_ready','cityQid',cityq,'countryQid',countryq,'candidates',jsonb_build_array(item,item||jsonb_build_object('status','published')),'rawQuery','do not persist fixture');
  if public.smart_catalog_demand_finish(city,key1,lease,result)<>'complete' then raise exception 'valid finish'; end if;
  b:=public.smart_catalog_demand_reserve(city,key1,'place');
  if b->>'status'<>'cached' or b#>>'{result,status}'<>'research_ready' or b#>'{result,qids}'<>jsonb_build_array('Q900000001') or (b->'result') ? 'rawQuery' or (b->'result') ? 'cards' then raise exception 'cache leak or canonical mismatch: %',b; end if;
  if (select count(*) from public.smart_catalog_demand_items where city_id=city and qid='Q900000001' and status='review')<>1 then raise exception 'duplicate or unreviewed item'; end if;
  a:=public.smart_catalog_demand_reserve(city,key2,'city'); lease:=(a->>'lease')::uuid;
  if public.smart_catalog_demand_finish(city,key2,lease,'{"status":"unavailable","candidates":[]}'::jsonb)<>'complete' or public.smart_catalog_demand_reserve(city,key2,'city')->>'status'<>'unavailable' then raise exception 'failed reservation retried'; end if;
  a:=public.smart_catalog_demand_reserve(city,key3,'place'); lease:=(a->>'lease')::uuid;
  update public.smart_catalog_demand_cache set reserved_at=now()-interval '6 minutes' where city_id=city and request_key=key3;
  if public.smart_catalog_demand_finish(city,key3,lease,'{"status":"no_candidates","candidates":[]}'::jsonb)<>'stale' then raise exception 'expired lease accepted'; end if;
  if public.smart_catalog_demand_reserve(city,repeat('d',64),'place')->>'status'<>'city_wait' then raise exception 'city cap bypassed'; end if;
  foreach ci in array ids[1:7] loop
    for k in 1..3 loop
      i:=i+1;
      a:=public.smart_catalog_demand_reserve(ci,md5(i::text)||md5('fixture'||i),'city');
      if a->>'status'<>'reserved' then raise exception 'global reserve %: %',i,a; end if;
    end loop;
  end loop;
  if public.smart_catalog_demand_reserve(ids[8],repeat('e',64),'city')->>'status'<>'budget_wait' then raise exception 'global cap bypassed'; end if;
end $test$;
rollback;
