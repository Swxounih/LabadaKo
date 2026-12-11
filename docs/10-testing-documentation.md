# 10 — Testing Documentation

## 10.1 Current state

**There is no automated test suite.** `backend/package.json` defines `"test": "echo \"No tests specified\" && exit 0"`, and the frontend has no test runner. Quality currently depends on:

- ESLint (`frontend`: 0 errors, 1 pre-existing `react-hooks/exhaustive-deps` warning in `hooks/useApi.js`).
- A production build (`vite build`) that succeeds.
- Manual API smoke checks with PowerShell/curl.
- Manual browser QA at several viewport sizes and color schemes.
- Manual print checks to PDF.

This is not sufficient for a production release. The plan below defines what to add and in what order.

## 10.2 Test levels

| Level | Scope | Tooling | Status |
|---|---|---|---|
| Static analysis | Syntax, hooks rules, unused imports | ESLint | IMPLEMENTED (one warning) |
| Unit | Pricing, change calculation, status transitions, date helpers | Vitest or node:test | PLANNED |
| Integration (API) | Routes + services + models against a test database | Supertest + Vitest/Jest | PLANNED |
| Component | Forms, filters, status badges, drawers | Vitest + React Testing Library | PLANNED |
| End-to-end | Intake → status → payment → tracking | Playwright | PLANNED |
| Manual / UAT | Shop workflow with real users | Checklist | PARTIALLY DONE (developer smoke only) |
| Performance | Listing and report queries at realistic volume | k6 / autocannon | PLANNED |
| Security | Auth, authorization, input handling, rate limits | Manual + automated | PLANNED (auth does not exist) |

## 10.3 What has been verified manually

The following checks were performed during development, but they are not codified as tests:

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

Use a dedicated MySQL database (for example `labadako_test`) created from `database/schema.sql` and truncated between tests.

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

## 10.6 Authentication and authorization tests (PLANNED)

These cannot be written until authentication exists.

- Login succeeds with valid credentials; fails generically otherwise.
- Password hash is never returned by any endpoint.
- Logout invalidates the session; the old cookie cannot access protected routes.
- Idle and absolute expiry work.
- Deactivated users cannot log in and existing sessions are revoked.
- Employee receives `403` on owner-only endpoints.
- Unauthenticated requests to staff endpoints receive `401`.
- Frontend redirects to `/login` and returns to the intended page after login.
- Role-based UI hides actions the API would reject.

## 10.7 Functional test scenarios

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

Expected: `billableKg = 3`, `base = 90`, `addonTotal = 15`, `total = 105`.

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

Add a pricing unit-test file and a status-transition unit-test file first. They are pure functions, fast to test, and protect the two rules most likely to cause money or workflow errors.
