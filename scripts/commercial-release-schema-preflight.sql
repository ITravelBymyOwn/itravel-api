-- Read-only metadata inventory for either ITBMO environment.
-- Presence is necessary, never sufficient for rollout: signatures, grants,
-- RLS, environment restrictions, migrations, provider and browser tests remain required.
-- No data rows, credentials, or mutations. Do not copy QA records to production.
with required_relations(name,area) as (values
 ('marketing_touchpoints','attribution'),('attributions','attribution'),
 ('creator_partners','creator'),('promo_codes','creator'),('promo_redemptions','creator'),
 ('creator_agreement_tasks','creator'),('creator_net_review_queue','finance'),
 ('smart_catalog_cities','catalog'),('smart_catalog_worker_control','catalog'),
 ('smart_catalog_photo_queue','catalog')
), required_rpcs(name,area) as (values
 ('itbmo_accounting_admin','authorization'),
 ('itbmo_creator_summary','creator'),('itbmo_enroll_creator','creator'),
 ('itbmo_publish_creator_deal_v2','creator'),('itbmo_creator_payment_history','finance'),
 ('itbmo_claim_creator_agreement_alerts','notifications'),('itbmo_mark_creator_deal_notified','notifications'),
 ('itbmo_admin_web_offer','creator'),('itbmo_reconcile_creator_net','finance'),
 ('itbmo_creator_outreach','outreach'),('itbmo_outreach_campaign_finance','outreach'),
 ('itbmo_outreach_ai_budget','cost_control')
), qa_only_rpcs(name) as (values
 ('itbmo_creator_creem_fee_review_qa'),('itbmo_creator_payout_batch_qa'),('itbmo_creator_payout_review_qa')
), relation_checks as (
 select 'relation' kind,area,name,to_regclass(format('public.%I',name)) is not null present from required_relations
), rpc_checks as (
 select 'rpc' kind,area,name,exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname=r.name) present from required_rpcs r
), checks as (select * from relation_checks union all select * from rpc_checks),
 qa_only as (
 select name,exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname=q.name) present from qa_only_rpcs q
)
select jsonb_build_object(
 'schema_gate',case when bool_and(present) then 'presence_only_pass_not_release_approval' else 'blocked_missing_schema' end,
 'required_count',count(*),
 'missing_count',count(*) filter(where not present),
 'missing',coalesce(jsonb_agg(jsonb_build_object('kind',kind,'area',area,'name',name) order by area,name) filter(where not present),'[]'::jsonb),
 'qa_only_functions',(select jsonb_agg(to_jsonb(qa_only) order by name) from qa_only)
) report from checks;
