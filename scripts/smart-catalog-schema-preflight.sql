-- ITBMO Smart Catalog schema preflight (read-only).
-- Run separately against explicitly selected QA and production projects.
-- Safe even before catalog schema exists. Does not read data rows, cron commands,
-- function bodies, default expressions, secrets, or user/payment information.
with relations as (
 select c.oid,c.relname,c.relkind,c.relrowsecurity,c.relforcerowsecurity,c.reloptions
 from pg_class c join pg_namespace n on n.oid=c.relnamespace
 where n.nspname='public' and left(c.relname,14)='smart_catalog_'
   and c.relkind in ('r','p','v','m')
), routines as (
 select p.oid,p.proname,pg_get_function_identity_arguments(p.oid) args,p.prosecdef
 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where n.nspname='public' and left(p.proname,14)='smart_catalog_'
), exposed_relations as (
 select r.relname,role_name, privilege
 from relations r cross join (values('anon'),('authenticated')) roles(role_name)
 cross join (values('SELECT'),('INSERT'),('UPDATE'),('DELETE'),('TRUNCATE'),('REFERENCES'),('TRIGGER')) perms(privilege)
 where has_table_privilege(role_name,r.oid,privilege)
), exposed_routines as (
 select p.proname,p.args,roles.role_name
 from routines p cross join (values('anon'),('authenticated')) roles(role_name)
 where has_function_privilege(role_name,p.oid,'EXECUTE')
), signatures as (
 select r.relname name,r.relkind::text kind,r.relrowsecurity rls,
    r.relforcerowsecurity force_rls,
    coalesce(r.reloptions @> array['security_invoker=true'],false) security_invoker,
    has_table_privilege('service_role',r.oid,'SELECT') server_read,
    (select coalesce(jsonb_agg(jsonb_build_array(a.attname,format_type(a.atttypid,a.atttypmod),a.attnotnull)
       order by a.attnum),'[]'::jsonb) from pg_attribute a
       where a.attrelid=r.oid and a.attnum>0 and not a.attisdropped) columns,
    (select coalesce(jsonb_agg(jsonb_build_array(conname,contype::text,convalidated)
       order by conname),'[]'::jsonb) from pg_constraint where conrelid=r.oid) constraints,
    (select coalesce(jsonb_agg(jsonb_build_array(i.relname,x.indisunique,x.indisvalid)
       order by i.relname),'[]'::jsonb) from pg_index x join pg_class i on i.oid=x.indexrelid
       where x.indrelid=r.oid) indexes
 from relations r
)
select jsonb_build_object(
 'generated_at',now(),
 'relation_count',(select count(*) from relations),
 'routine_count',(select count(*) from routines),
 'relations',coalesce((select jsonb_agg(to_jsonb(s) order by name) from signatures s),'[]'::jsonb),
 'routines',coalesce((select jsonb_agg(jsonb_build_object('name',proname,'args',args,
   'security_definer',prosecdef,'server_execute',has_function_privilege('service_role',oid,'EXECUTE'))
   order by proname,args) from routines),'[]'::jsonb),
 'public_relation_grants',coalesce((select jsonb_agg(to_jsonb(e) order by relname,role_name,privilege) from exposed_relations e),'[]'::jsonb),
 'public_routine_grants',coalesce((select jsonb_agg(to_jsonb(e) order by proname,args,role_name) from exposed_routines e),'[]'::jsonb),
 'tables_without_rls',coalesce((select jsonb_agg(relname order by relname) from relations where relkind in ('r','p') and not relrowsecurity),'[]'::jsonb),
 'required_base',jsonb_build_object(
  'cities',to_regclass('public.smart_catalog_cities') is not null,
  'progressive_read',to_regclass('public.smart_catalog_progressive_cards_v1') is not null,
  'worker_control',to_regclass('public.smart_catalog_worker_control') is not null,
  'photo_control',to_regclass('public.smart_catalog_photo_prepare_control') is not null)
) as preflight;
