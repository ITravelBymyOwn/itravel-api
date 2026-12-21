# Smart Catalog — QA research automation v2
Scope: `preview/astra` and Supabase `gpfoqnnznncqisunmrlc` only.
Applied migrations are archived under docs/qa-migrations (not automatically applied to other environments). No secrets are stored in this repository.
- Supabase Cron checks every 5 minutes, no Edge invocation when idle, 30 attempts per UTC day, one active lease per queue.
- Internal bearer is generated in QA Vault, hash checked by service-role-only RPC. Public Edge invocation uses custom authentication before research; no browser credentials or learner data enter the worker.
- Five-minute lease, bounded external requests, 3 attempts with 10/20 minute retry delays. Abandoned leases can be recovered and stale completions cannot overwrite a newer lease.
- Primary Wikidata source uses ranked attraction candidates; a geographically scoped Wikipedia/Wikidata fallback verifies city identity / country and yields only review candidates. No automatic publication, LLM, or claims of seasonality or transport accuracy.
- Human QA review and complete six-language/rights checks are still required. The existing published seed is unchanged. Photo gap queue remains separate and is not processed automatically.
- QA stop switch: `select cron.unschedule('itbmo-smart-catalog-qa-v2');`. Only execute in the QA project.
- Inspect status: select id,status,attempt_count,retry_after from public.smart_catalog_cities; no personal data.

## First real review: Salzburg
The primary source failed and the fallback completed, returning 24 geographically scoped candidates. All had at least one missing language field; irrelevant results were excluded. Official Salzburg tourism sources were used to prepare 8 attractions, 3 excursions and 3 strategic accommodation areas; all 14 descriptions and guides were authored in ES/EN/DE/FR/PT/IT. Published manually in QA only, original research preserved separately in research_evidence; 14 photo tasks pending. Duration ranges are planning estimates, not operating times. Sources and exact reviewed payload: smart-catalog-salzburg-reviewed.json.

## Research reliability increment
- Primary lookup uses exact Wikidata labels across ES/EN/DE/FR/PT/IT. Empty primary results or unavailable source use one fallback; multiple matching city QIDs do not trigger guessing. A known primary QID is checked against fallback identity.
- Both paths gather at most five photo metadata candidates per run (two concurrent requests maximum), still subject to manual license, subject and attribution review. No automatic publication or LLM calls.
- Regression: 31 combined Smart Journey / catalog tests passing with Node 24. Production remains untouched.
