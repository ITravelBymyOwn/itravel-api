# QA — Reposición fotográfica por identidad exacta (v18)

- Migration: 20261226152553_smart_catalog_refill_draft_photo_qa.sql.
- Worker v18 in QA, existing cron unchanged. Refill only after authenticated photo claim returns idle; at most 4 per refill, up to 8 pending. Existing global cap 96 attempts/day and 14-minute pacing are unchanged.
- Select unique, unapproved review candidates with exact QID, country and city identity, source-supported location, route review eligibility, English source label and no known closure. Prefer geographic diversity; prevent repeated QIDs across the queue. No automatic publication or preparation authorization.
- Recheck current city payload and Wikidata country at claim, exact P18/P180 only; no free-text fallback. Exact candidates stay quality_review; unavailable and retry are distinct. Photo licensing and independent visual review remain mandatory.
- The scheduler's existing dispatch gate requires eligible city research OR an eligible pending photo job; the next dispatched city tick can refill an empty queue, but if BOTH research lanes are idle/limited, the gate will not dispatch solely for refill or historical mobility. Do not equate cron success with actual worker execution. Audit this separately before adjusting the gate.
- No production/main release. No additional cron schedule or AI provider.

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
