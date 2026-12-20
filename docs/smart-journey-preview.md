# Smart Journey — Preview/astra, increment 1

Approved 2026-12-20. **Do not merge to main without Esteban's explicit approval.**
This opt-in pilot is opened using `/planner?smartjourney=1` (or existing planner HTML route with the same query). The normal planner is unchanged in behavior when the query is absent.

## Pilot
- Deterministic, local bilingual-to-six-language catalog seed: Reykjavík/IS and Barcelona/ES only. Catalog entries have stable IDs, concise six-language descriptions, indicative duration, source or city tourism reference; excursions have transport options and seasonal flags. No live availability, rates, verified openings or photos yet. Catalog is intentionally not exhaustive.
- The optional new-excursion screen offers catalog options and tentative date slots, skipping used days, transit, out-of-season dates and too-short windows. A blank day window can be estimated only as a provisional 08:00–20:00 window; not a fixed booking. No auto-commit: the existing form and Save button remain authoritative. Unknown transfer boundaries are excluded when known as boundaries; a later route edit must be revalidated by existing flow.
- Existing post-payment preference form has attraction search and append to mustDo. Zones can populate the existing area choice, but will not replace a named hotel/address or nonempty different lodging field. Repeated tourist stays are excluded from this integration until stay-ID migration is validated. No change to legacy data contract or TIE/V3.
- Quick guide has local contextual transport/season/lodging answers; it does not consume tokens or touch existing 10-query Info Chat quota. It is not a replacement for the open chat UI.
- No database changes, external calls, real bookings, payment settings, or marketing sends.
- Existing source code and data files are unchanged except opt-in hooks and stylesheet/script loading.

## Booking
Historical affiliate master: CJ account exists, Booking application on pause before submission; no approved affiliation or tracked deep link. Payoneer was deferred. Do not invent links, use publisher CID as tracking ID, imply partnership, or activate paid services. Booking official program uses Awin/CJ by region: https://www.booking.com/affiliate-program/v2/index.html ; CJ payment information https://www.cj.com/publisher . Next: verify approval and permitted tracking links when user decides to resume. Smart Stay should recommend areas independently of commissions; authorized deep link only once available; disclosure, six languages, click attribution, no unverified price/availability.

## Next work before release
1. Full scenario fixtures (transit with overnight; repeated city by stay id; same city excursion then stay; overnight transfer, shared dates, fixed reservation, unknown dates, <=30 unique tourism dates), and current-generation golden snapshots. Do not loosen legacy invariants until tests pass. Replace city-name keys only with migration and adapter that preserve legacy paid drafts and existing itinerary language support.
2. Global catalog ingestion using GeoNames IDs, open datasets and independently licensed photos; source/license/attribution provenance, localized names and descriptions, quality/season confidence, dedupe, public candidate moderation and privacy. Expand destination coverage incrementally and add source-level validation, photo rights and image lazy loading.
3. Actual journey flow pre-registration with autosave, structured attraction/area preferences per stay, day-trip circuit IDs and route manifests, calendar validation incl. fixed reservations, arrival/departure authority, transport and season. Provisional recommendations must not become user-fixed times. Include route-based accessibility, actual travel burden, daylight, closures, seasonal/operational uncertainty. Never erase manual entries.
4. Feed compact structured catalog evidence to TIE and V3 via backward-compatible versioned contract. Compare wall time, token usage, outcome quality, repair calls and cost across identical test cases. No claim of measured savings before benchmark.
5. Open deterministic Info Chat / intent routing, no quota consumption for exact catalog/context lookup, explicit generative fallback only via existing authenticated paid entitlement (10 queries), no speculative answers; avoid exposure of private travel data.
6. Complete browser end-to-end validation on Preview, desktop/mobile, six languages, existing checkout/attribution/creator/VELYRA protections, realistic latency and GA4 funnel. No activation outside Preview.

## Test
`node --test tests/smart-journey.test.cjs` (8 passing at initial pilot). Pilot unit coverage is not complete end-to-end validation.

### Browser QA — 2026-12-20
Reykjavík, 15–18 January 2027, signed-in Preview. Golden Circle selected and saved on day 1; day 1 was then omitted from smart recommendation choices. Manual entry still allowed another excursion on day 1 in the baseline guided planner. Corrected the manual day selector, save guard, add button, and existing excursion rescheduling; prior invalid drafts are not silently rewritten. Regression test added. Browser retest required after deployment.

### Preview increment — pre-payment discovery
Browser QA of previous commit verified occupied days disabled, default next free day, manual entry on day 2, rescheduling to day 3 freeing day 2, and all four occupied days disabling add. Added optional route-stage attraction selection with localized categories, search, season across stay, conservative time-budget warning and per-stay city-scoped IDs. The existing city-level mustDo field is seeded only when empty and not previously saved, without combining distinct countries. No LLM or network calls. Existing generator and checkout unchanged. Per-stay scheduling for repeats, wider catalog, verified photo rights, lodging optimization and paid end-to-end validation remain pending.