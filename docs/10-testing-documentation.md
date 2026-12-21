# 10 — Testing Documentation

## 10.1 Current state

**Automated coverage is minimal and must not be overstated.** The backend now has **unit tests** via built-in `node --test` — `npm test` in `backend/` runs **43 passing tests** across pricing/change (`tests/pricing.test.js`), order filter validation (`tests/orderFilters.test.js`), Xendit payment logic (`tests/xendit.test.js`), and pickup & delivery rules + public tracking whitelist (`tests/delivery.test.js`, added 2026-12-18) — but no API integration tests. The frontend has a Playwright suite (`frontend/tests/`, `@playwright/test`) covering the auth flow, but no unit/component runner. Quality currently rests on:

- ESLint (`frontend`: 0 errors, 1 pre-existing `react-hooks/exhaustive-deps` warning in `hooks/useApi.js` — re-verified 2026-12-18 after the pickup & delivery UI).
- A production build (`vite build`) — rebuilt and verified succeeding on 2026-12-18 after the pickup & delivery UI; rebuild again before any release, as `dist/` is gitignored build output.
- Live API verification performed during the fix waves (documented in [MVP-CHECKLIST.md](MVP-CHECKLIST.md)): DB-priced quotes incl. percent add-ons and dynamic services, OWNER `403` vs owner `200`, settings hours round-trip, create-with-add-ons, partial payment → overpay `400` (rollback) → full payment, `paidAmount`/history on detail, `serviceId` filter, stripped tracking payload, customer create/find-by-phone/search.
**Pickup & delivery checks (2026-12-18, pre-handover):** backend `npm test` (43 pass, incl. `tests/delivery.test.js`: fulfillment→leg mapping, per-leg flat fee math, status transition table, slot validation, public tracking whitelist with delivery fields, price-pending flag), frontend `npm run lint` (0 errors, 1 pre-existing warning) and `npm run build` (success).

- **Live API smoke against local MySQL (2026-12-18, passed):** ran `migrate-delivery.js` twice (first run added columns/tables, second run idempotent no-ops) and booted the API (`ensureDeliverySchema` logged `Pickup & delivery schema ready`); verified `GET /api/public/info`; created a `pickup_and_delivery` order without weight (`pricePending: true`, `deliveryFee` = 2× zone fee, 2 scheduled legs); confirmed `received → washing` rejected while pending; `POST /api/orders/:id/weigh` computed base from DB catalog (5 kg × ₱90 = ₱450, total ₱550 incl. ₱100 delivery) and a second weigh was rejected; advanced to `ready`; ran pickup leg assign → dispatch → deliver; confirmed manual `claimed` rejected with an open return leg; ran return leg assign → dispatch; confirmed `deliver` without payment rejected, then `deliver` with cash COD succeeded (order `claimed`, `paid: true`, `paidAmount` = total, payment row recorded); verified public tracking payload contains 2 whitelisted legs, no address/internal ids, `pricePending: false`; `GET /api/deliveries?status=all` returned deliveries + counts; created a second pickup-only pending order, confirmed `stats.pendingPriceCount` incremented and `reports/range`/`reports/daily` counted it in `pendingCount` while excluding it from sales/kg/avg (delivery fees included in summary), then weighed it; exercised OWNER zone create/patch/delete and confirmed deleted zone no longer public; confirmed `/api/deliveries` and `/api/orders/stats` return `401` unauthenticated. Smoke test orders were deleted afterwards.
- **Still pending:** browser UI walkthrough of the delivery pages/drawers/tracking SSE, Playwright delivery e2e + API integration tests, and Railway deploy smoke.

- Playwright (`frontend/tests/auth-flow.spec.js`, 6 tests: login page renders, owner/staff login, unauthenticated redirect, logout, create-order attempt). `test-results/.last-run.json` reported **passed** at 17:47 on 2026-12-11 — but treat the create-order test cautiously: it asserts the Orders heading is visible, which is true even if submit fails behind the drawer, and the full intake→ready→claimed→tracking lifecycle is **not** covered. `frontend/tests/debug.spec.js` is a diagnostic harness (dumps `#root` HTML), not a regression test.
- Manual API smoke checks with PowerShell/curl (v1-era results are listed in §10.3; several no longer hold under v2 — e.g. quote-with-add-ons now returns `400`).
- Manual browser QA at several viewport sizes and color schemes, and manual print checks (**v1-era; stale for v2**, re-run after fixes).

> Lesson from the v2 migration: the Playwright suite *existed* but the white-screen and pricing regressions still shipped, because the suite didn't assert what mattered (page content on `/`, `/track`; quote-with-add-ons; order persistence). Passing ≠ covered. Tighten assertions before trusting green runs.

This is not sufficient for a production release. The plan below defines what to add and in what order. Entry/exit criteria in §10.11 are unchanged.

## 10.2 Test levels

| Level | Scope | Tooling | Status |
|---|---|---|---|
| Static analysis | Syntax, hooks rules, unused imports | ESLint | IMPLEMENTED (one warning) |
| Unit | Pricing, change calculation, status transitions, date helpers, order filters, delivery rules + tracking whitelist | node:test | PARTIALLY IMPLEMENTED (43 tests passing incl. pricing/change, filters, Xendit, delivery state machine/fees/slots + public tracking payload whitelist; order status transitions & dates still untested) |
| Integration (API) | Routes + services + models against a test database | Supertest + Vitest/Jest | PLANNED |
| Component | Forms, filters, status badges, drawers | Vitest + React Testing Library | PLANNED |
| End-to-end | Intake → status → payment → tracking | Playwright | PARTIALLY IMPLEMENTED (auth-flow suite exists and passed 2026-12-11; lifecycle/tracking not covered, create assertion weak) |
| Manual / UAT | Shop workflow with real users | Checklist | PARTIALLY DONE (developer smoke only; v1-era, re-run for v2) |
| Performance | Listing and report queries at realistic volume | k6 / autocannon | PLANNED |
| Security | Auth, authorization, input handling, rate limits | Manual + automated | PARTIALLY IMPLEMENTED (auth flows covered by Playwright; 403 enforcement, expiry, and rate-limit tests still needed — features themselves incomplete) |

## 10.3 What has been verified manually

The following checks were performed during development (v1-era), but they are not codified as tests. **Several no longer hold under v2** — notably filters (`service` param), quote-with-add-ons pricing, and `Landing`/`Tracking` rendering — and must be re-run after the Phase 1/8 fixes in [MVP-CHECKLIST.md](MVP-CHECKLIST.md):

- `GET /api/services`, `/api/quote`, `/api/change` return expected pricing.
- Order listing returns counts and pagination; filters (`status`, `service`, `paid`, `rush`, `sort`) behave correctly.
- `GET /api/orders/stats` returns today/yesterday/week/status data.
- `GET /api/reports/range?from=…&to=…&compare=1` returns summary, previous period, service mix, and daily points.
- `GET /api/reports/unclaimed` returns ready orders with days waiting.
- `GET /api/track/:claimNo` returns public-safe data and rejects malformed/unknown claims.
- Creating orders, advancing status, and marking paid work through the UI.
- Dashboard, Orders, Reports, Landing, and Tracking render at 1440, 1024, and 390 px in light and dark schemes.
- Intake and detail drawers, filters, empty states, unclaimed table, CSV export, and print styles render correctly.
- Claim stub prints at 148 × 105 mm; sales report prints at A4.
- Temporary test orders were removed after verification.

These are historical smoke checks, not repeatable regression tests.

## 10.4 Proposed unit tests

Priority order:

1. **Pricing** (`backend/src/utils/pricing.js`)
   - 3 kg minimum: 2 kg bills as 3 kg.
   - Each service rate.
   - Add-on totals and unknown add-on rejection.
   - Rush fee = 25% of base, not of add-ons.
   - Rounding to two decimals.
   - Zero/negative/non-numeric weight rejection.
2. **Change calculation**
   - Exact cash → 0 change.
   - Overpayment → correct change.
   - Insufficient cash → error.
3. **Status machine** (`backend/src/utils/status.js`)
   - Every valid transition.
   - Skipping and reversal rejected.
   - `claimed` has no next status.
4. **Dates** (`backend/src/utils/dates.js`, `frontend/src/utils/dates.js`)
   - Asia/Manila day boundaries.
   - Inclusive ranges, month grouping, DST-free arithmetic.
5. **Service layer**
   - Missing customer name → `400`.
   - Unknown order → `404`.
   - Invalid transition → `400`.

## 10.5 Proposed integration/API tests

Use a dedicated MySQL database (for example `labadako_test`) created from `database/schema_v2.sql` and truncated between tests (seed with `database/seeds_v2.sql` for RBAC/catalog fixtures).

| Area | Cases |
|---|---|
| Orders | Create with minimum/varied weights; list pagination; search by claim/name/phone; service/payment/rush filters; sort variants |
| Status | Full happy path; invalid transition; history length after each step |
| Payment | Mark paid; claim auto-pays; already-paid behavior |
| Reports | Daily totals; range with/without comparison; unclaimed minDays |
| Tracking | Public field allow-list; first-name-only; malformed and missing claims |
| Validation | Bad IDs, bad filters, oversized limit, reversed/oversized report range |
| Errors | JSON parse error, duplicate claim, unknown route |

Recommendation: use `node:test` with Supertest if avoiding new frameworks, or Vitest for a single frontend/backend toolchain. Pin a test database name so development data is never touched.

## 10.6 Authentication and authorization tests (PARTIALLY IMPLEMENTED)

Authentication now exists, and Playwright's `auth-flow.spec.js` covers: login page renders, owner/staff login reaches `/dashboard` and `/orders`, unauthenticated `/orders` redirects to `/login`, logout returns to `/login`. Still to add (several test features that don't exist yet — write the test with the fix):

- Login fails generically with wrong credentials; deactivated user cannot log in and existing sessions are revoked (Playwright + API).
- Password hash is never returned by any endpoint (API assertion on login/`/me` payloads).
- Logout invalidates the session; the old cookie cannot access protected routes (API; also catches the `connect.sid` clear-cookie bug).
- Idle expiry works (feature missing) and absolute expiry works if/when implemented.
- Employee receives `403` on owner-only endpoints (feature missing — enforcement not applied).
- Unauthenticated requests to staff endpoints receive `401` (live-verified manually for `/api/orders`; codify it).
- Frontend redirects to `/login` **and returns to the intended page** after login (partially covered; returning-destination untested).
- Role-based UI hides actions the API would reject (no permission-gated UI yet).
- Login rate-limiting rejects brute-force attempts (feature missing).
- Self-service profile: rename persists with role-escalation fields ignored, wrong current password rejected, self password change rotates credentials, staff `403` on the owner reset endpoint, owner reset restores staff login — **live-verified manually 2026-12-11; not yet codified in Playwright**.

## 10.7 Functional test scenarios

> Expected peso amounts below use the **v1 hardcoded rates** and must be re-based on DB catalog prices when these scenarios are automated (seeded DB currently: `wash_only` 50, `wash_dry` 70, `wash_dry_fold` 90, `dry_clean` 150, `ironing` 40; `fabric_conditioner` 20). Pricing itself is DB-driven as of the fix waves and unit-tested.

| ID | Scenario | Expected |
|---|---|---|
| FT-001 | Create a 2 kg wash-only order | Bills 3 kg × ₱30 = ₱90; status received |
| FT-002 | Create a 6.5 kg wash-dry-fold order with conditioner, rush | Base ₱390 + ₱15 + ₱97.50 = ₱502.50 |
| FT-003 | Advance received → washing → ready → claimed | Allowed; history has four rows; paid becomes true |
| FT-004 | Attempt received → ready | `400`; no change |
| FT-005 | Search by partial phone | Matching orders returned |
| FT-006 | Filter ready + unpaid | Only ready, unpaid orders; counts reflect filters |
| FT-007 | Mark an unpaid order paid | `paid: true`; dashboard outstanding decreases |
| FT-008 | Track a valid claim | Safe fields only, no phone/notes/id |
| FT-009 | Track an invalid format | `400` with format hint |
| FT-010 | Export sales CSV | One row per day plus summary rows |
| FT-011 | Print a stub | Only the stub appears on a 148 × 105 mm page |
| FT-012 | Unclaimed report minDays=3 | Only ready orders waiting ≥3 days |

## 10.8 Sample test case template

```markdown
### TC-<module>-<number>: <short title>

- **Requirement:** FR-### / NFR-###
- **Preconditions:** database seeded, API running, user state
- **Test data:**
  - serviceType:
  - weightKg:
  - addons:
- **Steps:**
  1. …
  2. …
- **Expected result:**
  - HTTP status:
  - Response fields:
  - Database state:
- **Actual result:**
- **Status:** Pass / Fail / Blocked
- **Evidence:** screenshot, request ID, or log line
- **Notes:**
```

## 10.9 API test example

```bash
curl -s http://localhost:3000/api/quote \
  -H "Content-Type: application/json" \
  -d '{"weightKg":2,"serviceType":"wash_only","rush":false,"addons":["fabric_conditioner"]}'
```

Expected (DB-driven pricing, live-verified 2026-12-11): `billableKg = 3`, `base` = 3 × DB `wash_only` rate (₱50) = 150, `addonTotal` = DB `fabric_conditioner` price (₱20), `total = 170`. Add-ons may be sent as string codes or `{code}` objects; unknown codes return `400`.

```bash
curl -s "http://localhost:3000/api/track/LS-20261211-0001"
```

Expected: safe public fields, or `404` if the claim does not exist.

## 10.10 User acceptance testing (UAT)

Conduct UAT with a shop owner and one employee on a staging copy:

1. Take in five bags with different services, weights, add-ons, and payment timing.
2. Move each through the workflow; verify the dashboard and unclaimed report.
3. Print/scan a stub and look up its claim number as a customer.
4. Mark payments and compare the day’s report with the cash drawer.
5. Attempt invalid operations (skip status, bad claim, empty form) and confirm friendly errors.
6. Complete a full day and reconcile sales, collected, and receivable.
7. Sign off on the wording, prices, and status labels.

## 10.11 Entry and exit criteria

**Entry:** feature code merged; database migrated; test data prepared; API running.

**Exit (MVP):**

- Unit and API suites pass in CI.
- No open critical/high defects.
- Authentication and authorization tests pass.
- UAT signed off.
- Build and lint clean.
- Backup/restore rehearsed.

## 10.12 Recommended next testing task

Add a pricing unit-test file and a status-transition unit-test file first. They are pure functions, fast to test, and protect the two rules most likely to cause money or workflow errors. Pricing tests must cover the **DB-driven** calculator once it lands (rates/min-kg/add-ons from catalog rows, percent-type add-ons, unknown codes) and would have caught the current add-on-object regression. In parallel, strengthen the Playwright create-order test to assert persistence (new claim number appears in the list / detail drawer opens with the created order), and add a `/track` rendering assertion — both gaps let v2 regressions pass a green run.
