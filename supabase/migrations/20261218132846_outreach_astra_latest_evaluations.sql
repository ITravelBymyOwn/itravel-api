create view public.outreach_astra_latest_evaluations with (security_invoker=true) as
select distinct on (prospect_id)
    prospect_id, prospect_version, market, locale, rule_version, coverage, observed_score,
    comparable, recommendation, created_at, reviewed_at
from public.outreach_astra_evaluations
order by prospect_id, created_at desc, id desc;
revoke all on public.outreach_astra_latest_evaluations from public, anon, authenticated, service_role;
grant select on public.outreach_astra_latest_evaluations to service_role;
comment on view public.outreach_astra_latest_evaluations is 'Most recent ASTRA evaluation per prospect; service-only, no evidence or contact data.';

