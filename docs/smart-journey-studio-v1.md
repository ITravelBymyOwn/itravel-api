# Smart Journey Studio — QA migration and acceptance criteria

Scope: preview/astra only. This is the first functional slice of a replacement route-building experience, not a production release.

## Evidence: live QA regression, 2026-12-28
- One traveler, Reykjavík 15–16 June 2027, seven selected Reykjanes stops, Blue Lagoon deselected, Reykjavík Maritime Museum added manually.
- PayPal sandbox checkout acknowledged, one real QA itinerary generation finished and saved (trip 0054ea1b-9e56-4c8e-8e81-9f2ada79b4bb).
- Six planned circuit stops were present; Lake Kleifarvatn absent without visible explanation. Museum was scheduled on day 2. Blue Lagoon not scheduled as a visit, but appeared in the circuit title and as a separate transfer location. Generated outbound/return bus transfers contradict the rental-car circuit. These are acceptance blockers, not approved behavior.
- English UI also displayed "Listo" and retained a stale incomplete-preferences message after save. No real payment performed.

## Target experience
One continuous visual travel design surface: route timeline (stays, transit, visits of a few hours, rest-only, return); active destination's discovery library; always-visible selections and day allocations. Add a card in one action, edit/remove/reorder without restarting; drag interaction optional, accessible buttons always available. Separate logistical information (dates, accommodation, transport) from inspiration. Use real verified images, attribution and transparent partial-data state; never fabricate a photograph, availability or safety claim. Show text-only cards immediately when no image is ready. Mobile: responsive destination library and selection tray, not a modal stack. Preserve the existing canonical story, payment and generation contracts while migrating behind preview opt-in.

## First slice
- Destination studio brings reviewed attractions, excursion circuits, manual additions and optional preferences into one tabbed library with a persistent selection tray.
- Attraction cards add/remove immediately; day-trip cards add a selected day and corridor directly into the canonical stay, after existing availability and corridor validation. Existing manual excursion editing remains reachable.
- Existing canonical data, photo attribution, partial-source treatment, language fallback, one-day-trip-per-day guard and transit exclusions retained. No database or production changes.
- Remaining steps: visual/mobile QA; whole-route workspace before and after each stay with inline date and transfer editing; explicit placement and priority controls; reconcile excursions as day routes rather than synthetic city transfers; deterministic post-generation selected-stop coverage report (placed/not placed/reason, user acceptance for omissions); neutral display names; verified practical route services; ensure the itinerary output, PDFs and workspaces all use the same semantics.

## Release gate
A selected stop must either be in the resulting itinerary or be clearly flagged with a reason and a suggested alternative. An excluded stop must never be silently added. Rental-car circuits must not receive synthetic bus transfers unless the user explicitly chooses a mixed mode. Manual attractions must continue to work if the catalog is unavailable. Test in all six enabled UI languages plus responsive desktop/mobile, with dates, transit, overnight-only, open-jaw, partial visits, repeated city and long multi-city routes. Do not promote main until QA is accepted.

## Second slice: full-screen route workspace (preview only)
- Opt-in `smartjourney=1` replaces the floating builder shell with a full-viewport responsive workspace, preserving minimize/resume, traveler, route, validation and payment contracts. Non-opt-in behavior is unchanged.
- Active destination library, selected activities and day board are persistent under dedicated tabs. Day trips show their original selected day and stop count. City activities are explicitly unassigned until generation; no simulated schedule or invented availability.
- Select existing destinations from the side rail without reopening setup; the separate Edit action retains access to logistical inputs. Quick access is restricted to route decision/review so incomplete setup is not bypassed.
- Existing day-trip move/edit/remove controls live under My selection. Remove a selected activity by its canonical normalized name, including overlapping reviewed/manual records in that stay only. Missing photos have an explicit neutral placeholder, not a substitute photograph.
- Automated tests cover exact dates over month boundaries, transit exclusion, selected-trip day preservation, safe removal of overlapping identity records and unknown city fallback. Whole route setup and postpayment remain incremental migrations; deterministic generation blockers above remain open.

## Third slice: lodging as a planning anchor (preview only)
- The destination studio includes a dedicated lodging tab and a persistent lodging summary. Separate choices: ITBMO recommends an area, known hotel/apartment/hostel, preferred area, or exact address. Catalog areas use existing source-backed cards and a one-action selection; missing photos remain marked as pending. Do not equate any area or user-supplied name/address with a reservation, verified address, or bookable availability.
- Users may defer lodging; a fixed location requires nonempty text before saving. Changing to recommendation or undecided clears stale location, and updates preserve the stay's other preferences. Split lodging/preferences editors merge against the latest canonical stay data instead of overwriting one another.
- Existing route preference seed into paid personalization and physical-stay generation continues to carry the selected location (`lodging_base`). Lodging kind and text transfer atomically. Conflicting repeated-city locations are not merged or guessed: the current final personalization remains city-level and must be reviewed. A future per-physical-stay lodging contract and final verification is required before claiming different hotels in the same city are optimized independently. Transit-only stays do not seed tourism lodging.
- No new booking provider, geocoding service, prices, licensing approval, storage expense, scheduler or production changes. Specific hotel/address is traveler-supplied, not independently verified. Existing catalog remains the only source of area cards. Tests cover save/reload, recommendation clearing stale anchors, unknown city, transit, conflicting anchors, paid preference preservation and the existing generator's lodging base field.
