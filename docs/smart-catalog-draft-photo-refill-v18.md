# QA — Reposición fotográfica por identidad exacta (v18)

- Migration: 20261226152553_smart_catalog_refill_draft_photo_qa.sql.
- Worker v18 in QA, existing cron unchanged. Refill only after authenticated photo claim returns idle; at most 4 per refill, up to 8 pending. Existing global cap 96 attempts/day and 14-minute pacing are unchanged.
- Select unique, unapproved review candidates with exact QID, country and city identity, source-supported location, route review eligibility, English source label and no known closure. Prefer geographic diversity; prevent repeated QIDs across the queue. No automatic publication or preparation authorization.
- Recheck current city payload and Wikidata country at claim, exact P18/P180 only; no free-text fallback. Exact candidates stay quality_review; unavailable and retry are distinct. Photo licensing and independent visual review remain mandatory.
- On 2026-12-26 the scheduler was updated with an independent, private maintenance gate (migration 20261226153710_smart_catalog_independent_maintenance_gate_qa.sql). It preserves the original two research predicates and dispatch authentication. No extra cron or schedule change: it enables previously skipped existing five-minute slots when historical mobility is pending or the photo lane is empty and an exact eligible candidate exists within the existing photo pacing and budget. Active leases prevent a maintenance-only dispatch. When all lanes have no eligible work, dispatch remains suppressed. This may increase actual Edge Function invocations and QA database activity relative to previously skipped slots; no LLM calls or higher research caps were added.
- No production/main release. No additional cron schedule or AI provider.

## First observed v18 cycle

At 15:35 UTC on 2026-12-26 the scheduled worker returned HTTP 200 and photo refill `refilled`, `enqueued: 4`, `pending_before: 0`, `max_pending: 8`. This confirms actual queue replenishment, not approval of any photos. The four jobs belong to four different cities.

At 15:40 UTC the next scheduled cycle returned HTTP 200: city `pace_wait`, mobility `processed` (4 selected, 4 enriched, 0 skipped/errors), photo `unavailable` (0 licensed exact candidates). Four historical rows were confirmed in the database; three other photo jobs remained pending. The failed exact-match photo was rejected rather than substituted. A photo-due predicate also existed at this tick, so this validates parallel execution, not yet a maintenance-only dispatch with both original predicates false.

## Dot operational checks

```sql
select status,count(*) from public.smart_catalog_photo_queue
where item_id ~ '^q[1-9][0-9]*$' group by status;
select count(*) filter(where payload->'mobilitySummary'->>'mode'='historical_stored_evidence') as backfilled,
count(*) filter(where payload->'mobilitySummary'->>'version' is null) as pending
from public.smart_catalog_cities where status='review' and payload->>'status'='review';
select created,status_code,content::jsonb->'photo' as photo,content::jsonb->'mobility' as mobility
from net._http_response where content like '%"mobility"%' order by created desc limit 10;
```

Alert if no refill after two actual successful worker invocations when pending is zero and eligible drafts exist; if no photo claim within the configured pacing window with pending and budget; if draft photos move to ready without a separate approved visual/license workflow; or historical mobility count stays unchanged while eligible backlog exists. Verify actual worker response, not only cron run status.
