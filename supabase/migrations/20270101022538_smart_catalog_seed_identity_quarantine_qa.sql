-- Identity quarantine: preserves every source row and all existing view rules.
-- Apply only after the catalog schema in the approved target; this execution is QA.
do $guard$
declare definition text; revised text;
  anchor constant text := 'WHERE c.status = ANY (ARRAY[''review''::text, ''published''::text])';
begin
  if to_regclass('public.smart_catalog_progressive_cards_v1') is null then raise exception 'missing_catalog_view'; end if;
  definition := pg_get_viewdef('public.smart_catalog_progressive_cards_v1'::regclass,true);
  if position('c.seed_qid IS NULL' in definition)>0 then return; end if;
  if position(anchor in definition)=0 then raise exception 'unexpected_catalog_view_definition'; end if;
  revised := replace(definition,anchor,anchor || ' AND (c.seed_qid IS NULL OR c.payload ->> ''cityQid'' = c.seed_qid)');
  execute 'CREATE OR REPLACE VIEW public.smart_catalog_progressive_cards_v1 WITH (security_invoker=true) AS ' || revised;
  if has_table_privilege('anon','public.smart_catalog_progressive_cards_v1','select') or has_table_privilege('authenticated','public.smart_catalog_progressive_cards_v1','select') or not has_table_privilege('service_role','public.smart_catalog_progressive_cards_v1','select') then
    raise exception 'unexpected_catalog_view_access';
  end if;
end $guard$;
