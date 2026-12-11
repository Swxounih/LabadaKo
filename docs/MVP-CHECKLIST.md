# MVP Checklist

**Rule:** an item is checked only when the repository contains working evidence. Partial work stays unchecked with a note. Requirements are traced in [03-functional-requirements.md](03-functional-requirements.md).

**Last reviewed:** 2026-12-11 (post-v2-migration audit, same day as the schema migration)

## Progress summary

| Phase                               | Done         | Total         | Status                               |
| ----------------------------------- | ------------ | ------------- | ------------------------------------ |
| 1. Core order management            | 5            | 12            | Regressed under v2 — intake/pricing broken, see notes |
| 2. Status workflow and payments     | 8            | 13            | Workflow done, payments partial (unrouted) |
| 3. Authentication and authorization | 8            | 11            | Implemented — enforcement & rate-limit gaps remain |
| 4. Employee management              | 2            | 6             | Model only, no endpoints/UI |
| 5. Customer management              | 2            | 6             | Walk-in on order; registry table/model unused |
| 6. Service and pricing management   | 6            | 7             | Stored in DB, but pricing computation still hardcoded |
| 7. Reports and analytics            | 9            | 10            | Implemented |
| 8. Public website and tracking      | 4            | 8             | Tracking page currently blank (layout bug) |
| 9. Testing and quality              | 1            | 12            | ESLint + Playwright suite exists; v1 manual QA stale |
| 10. Deployment and operations       | 4            | 10            | Local only |
| 11. Documentation                   | 7            | 7             | Updated for the v2 migration (this audit) |
| **Total**                           | **56**       | **102**       | **55% of the full MVP target**       |

**Reading this correctly:** the headline total is unchanged, but its composition churned. Authentication and the normalized 13-table schema landed (+12-ish items across Phases 3–6), while v1 capabilities regressed or went unverified under v2 (order intake with add-ons returns `400`, service filter is a no-op, `/track` renders blank, production build and manual QA pre-date the migration). Trust the per-phase notes over the percentage. The *operational core* is still not safely deployable until the Phase 1/2/8 regressions are fixed and re-verified live.

---

## Phase 1 — Core order management

- [ ] Create an order with customer name and optional phone — **PARTIAL (v2 regressed):** v2 payload (`customerId`/`walkin_*`, `serviceId`, `userId`, `addonIds`) is wired in `OrderIntakeDrawer.jsx` + `POST /api/orders`, but add-on orders fail in pricing (see below) and persistence is only weakly verified — **re-verify live**
- [ ] Capture service, weight, add-ons, rush flag, upfront payment, and notes — **PARTIAL:** form captures all fields; add-on path broken, service select only recently fixed by returning catalog `id`s
- [ ] Calculate prices on the server (rates, 3 kg minimum, add-ons, 25% rush) — **PARTIAL:** `computePrice` (`backend/src/utils/pricing.js`) still uses hardcoded rates/add-ons and rejects the DB addon objects the v2 code passes (`400 Unknown add-on: [object Object]`, live-verified 2026-12-11); DB prices are ignored (quote `wash_dry` = ₱45 hardcoded vs ₱70 in `services` table)
- [ ] Show a live quote before saving — **PARTIAL:** `POST /api/quote` works with no add-ons, fails with add-ons in either payload style (`400`)
- [X] Generate a unique claim number in `LS-YYYYMMDD-NNNN` format — `Order.js`, unique index `uk_claim_no`
- [X] Render a printable claim stub — `ClaimStub.jsx` (v2-aware; browser print only; print QA is v1-era, re-verify after fixes)
- [X] List orders with pagination — `GET /api/orders` (envelope unchanged: `orders`, `counts`, `pagination`)
- [X] Search by claim number, customer name, or phone — backend `q` covers claim number, linked customer, and walk-in fields
- [ ] Filter by status, service, payment, and rush; sort by newest, oldest, total, or waiting — **PARTIAL:** status/paid/rush/sort work; **service filter is broken** (frontend sends `?service=<code>`, backend list reads `serviceId` and ignores `service`; filter dropdown options are also built from the v1 map shape in `Orders.jsx`)
- [X] Show order detail with price breakdown and status history — `GET /api/orders/:id`, `OrderDetailDrawer.jsx` (normalizes v2 `customer`/`service` objects)
- [ ] Edit permitted order fields after creation — **PLANNED (FR-048)**
- [ ] Cancel an order with a reason — **PLANNED, awaiting lifecycle decision (FR-049)**

## Phase 2 — Status workflow and payments

- [X] Support `received`, `washing`, `ready`, `claimed` — `backend/src/utils/status.js`
- [X] Allow only the next status; reject skips and reversals
- [X] Append an `order_status_history` row for every transition (renamed from `status_history` in v2, now with `changed_by`)
- [X] Set `ready_at` when an order becomes ready
- [X] Set `claimed_at` when an order is claimed
- [X] Set `paid = 1` automatically when claimed
- [ ] Mark an order fully paid at intake — **PARTIAL:** `paid` flag accepted on create; tied to the unverified create flow above
- [X] Mark an order fully paid later — `PATCH /api/orders/:id/pay` (legacy endpoint; writes no `payments` row)
- [X] Show a four-step progress timeline with timestamps in the detail drawer
- [ ] Record the amount actually paid — **PARTIAL (FR-072):** `payments` table, `Payment`/`Order.recordPayment` logic exist, but `POST /api/orders/:id/payments` is **not registered** in `orderRoutes.js`, and no UI records amounts; orders still carry only the boolean `paid` flag
- [ ] Support partial payments and show a remaining balance — **PARTIAL (FR-073):** summing logic exists in `Order.recordPayment`, but it is unreachable (no route/UI) and no balance is displayed anywhere
- [ ] Record a payment method and reference, with payment history — **PARTIAL (FR-074, FR-075):** schema (`method` enum, `reference`) and `getOrderPayments` exist; endpoints unregistered, reference is client-supplied, not generated
- [ ] Produce a payment receipt and support refunds — **PLANNED (FR-076)**

> Note: order creation now writes the order, `order_addons`, and initial history row in one transaction. Status advances still write the order update and history row as separate statements — a mid-operation failure could leave an audit gap (NFR-009).

## Phase 3 — Authentication and authorization

- [X] Create a `users` table with a password hash, role, and active flag — `database/schema_v2.sql` (`users.role_id` → `roles`), seeded `OWNER`/`EMPLOYEE`
- [X] Provide login (`POST /api/auth/login`) and a login page — `authController.js`, `frontend/src/pages/Login.jsx` (Playwright-verified)
- [X] Provide logout that invalidates the session — `req.session.destroy()` (note: clears cookie name `connect.sid` but the session cookie is `labadako.sid`; server-side session is still destroyed)
- [ ] Manage sessions or tokens with idle and absolute expiry — **PARTIAL (FR-005):** `express-session` cookie `maxAge` 8 hours (absolute-ish); **no idle-timeout enforcement**
- [X] Hash passwords with Argon2id or bcrypt — bcryptjs, cost 12 (`User.js`)
- [X] Require authentication on every staff endpoint and return `401` — `requireAuth` on orders/reports routers (live-verified: unauthenticated `GET /api/orders` → `401`); catalog/quote/track/health remain public by design
- [X] Define `OWNER` and `EMPLOYEE` roles with a confirmed permission matrix — `roles`/`permissions`/`role_permissions` seeded in `seeds_v2.sql` (OWNER = all, EMPLOYEE = operational set)
- [ ] Enforce permissions and return `403` — **PARTIAL (FR-008):** `requireRole`/`requirePermission` middleware exists but is applied **nowhere** (the reports OWNER check in `routes/index.js` is commented out); any authenticated user can use every staff endpoint
- [X] Guard staff frontend routes and redirect to `/login` — `RequireAuth` in `App.jsx` (Playwright-verified redirect)
- [ ] Rate-limit login attempts and record failures — **PLANNED:** no limiter anywhere in the backend; no failed-attempt recording
- [X] Record which user created or changed an order — `orders.user_id`, `order_status_history.changed_by` (note: `OrderDetailDrawer` still hardcodes `changedBy = 1`; tile/intake pass the real user)

> **Remaining gaps:** permission enforcement (403), idle-session expiry, and login rate-limiting. Authentication itself is no longer the deployment blocker — the Phase 1/2/8 regressions are. See [07-authentication-authorization.md](07-authentication-authorization.md).

## Phase 4 — Employee management

- [ ] Create an employee account (Owner/Admin) — **PARTIAL (FR-010):** `User.createUser` model exists; no endpoint or UI
- [ ] List and search employee accounts — **PARTIAL (FR-011):** `User.listUsers` model exists; no endpoint or UI
- [ ] Edit an employee’s name, contact details, and role — **PARTIAL (FR-012):** `User.updateUser` model exists; no endpoint or UI
- [ ] Deactivate and reactivate an account — **PARTIAL (FR-013):** `active` flag handled by `updateUser`; no endpoint or UI to toggle it
- [X] Block deactivated employees from logging in — login, `/auth/me`, and `requireAuth` all reject inactive users
- [X] Keep historical orders attributed to deactivated employees — deactivation is a flag, not a delete; `orders.user_id` (FK `ON DELETE RESTRICT`) is retained

## Phase 5 — Customer management

- [X] Store a customer name and optional phone on each order — v2: linked `customers` row **or** `walkin_*` snapshot fields on `orders` (`customer_name`/`phone` columns are gone)
- [X] Support walk-in customers with no account — `walkin_given_name`/`middle_name`/`surname`/`phone` on the order, parsed in the intake drawer
- [ ] Maintain a reusable `customers` record separate from orders — **PARTIAL (FR-021):** table + full `Customer` model (`search`, `createCustomer`, `updateCustomer`, `findOrCreate`) exist but are unused — no routes, and intake always sends `customerId: null`
- [ ] Search customers by name or phone — **PARTIAL (FR-022):** `Customer.search` model exists, no endpoint/UI (order-list search does match linked customers)
- [ ] Update customer contact details — **PARTIAL (FR-023):** `Customer.updateCustomer` model exists, no endpoint/UI
- [ ] Warn staff about a likely duplicate customer — **PLANNED (FR-025):** no duplicate detection anywhere in the UI flow

## Phase 6 — Service and pricing management

- [X] Expose available services and per-kg prices — `GET /api/services` (DB-backed, includes `id`, `code`, `name`, `pricePerKg`, `minKg`)
- [X] Expose add-ons and flat prices — same endpoint (note: DB also has a `percent`-type add-on, `rush`)
- [X] Bill a minimum of 3 kg per load — seam: enforced by hardcoded `MIN_KG` in `computePrice`; per-service `services.min_kg` (e.g. `dry_clean` = 1) is **not** consulted
- [X] Add a 25% rush surcharge to the base price — hardcoded `RUSH_SURCHARGE`; `business_settings` table exists but is unused
- [X] Treat the server as the pricing authority; the client only displays quotes
- [X] Store services and prices in the database — `services`/`addons` tables seeded from `seeds_v2.sql` and served by the catalog endpoint. **Caveat:** price *computation* still uses hardcoded constants in `utils/pricing.js`, so DB price edits currently have no effect on quotes/order totals (and DB codes like `special_detergent` are unknown to the calculator)
- [ ] Let the Owner/Admin create and edit services and prices without a deploy — **PARTIAL (FR-034):** `Service` create/update/deactivate model functions exist; no admin endpoints or UI

## Phase 7 — Reports and analytics

- [X] Produce a daily sales report — `GET /api/reports/daily`
- [X] Produce a sales report for a custom date range — `GET /api/reports/range`
- [X] Report orders, kilos, sales, collected, receivable, and average ticket
- [X] Compare a period with the preceding equal-length period — `compare=1`
- [X] Break sales down by service
- [X] Break sales down by day, including days with no orders
- [X] List ready-but-unclaimed orders with days waiting — `GET /api/reports/unclaimed` (note: frontend unclaimed table/CSV still read v1 fields `customerName`/`phone`/`serviceType`, so cells render blank against v2 objects)
- [X] Export report data as CSV and print the report
- [X] Summarize today, yesterday, the week, and the status pipeline on the dashboard — `GET /api/orders/stats`
- [ ] Attribute collections by payment date — **PARTIAL:** reports still derive “collected” from the current `paid` flag, not payment timestamps (the `payments` table exists but is unreachable — see Phase 2)

## Phase 8 — Public website and tracking

- [X] Describe the shop and list services with prices — `pages/Landing.jsx` (note: prices are **hardcoded** in the page — e.g. wash-dry-fold ₱60 — and have diverged from DB prices, ₱90)
- [X] Look up an order by claim number without logging in — `GET /api/track/:claimNo`
- [X] Return only safe fields (first name, service label, weight, total, paid, status, timestamps, history) — note: v2 history entries now carry staff `changedBy {id, username}` to the public, which should be stripped (see FR-092)
- [X] Reject malformed claim numbers with `400` and unknown claims with `404`
- [ ] Show a four-step progress indicator with status messages — **PARTIAL:** `pages/Tracking.jsx` is unchanged and correct, but currently renders blank because the shared `PublicLayout` was converted to `<Outlet />` routing while `Tracking` still uses it as a children-wrapper
- [ ] Show an expected completion date — **PLANNED (FR-096)**
- [ ] Rate-limit the tracking endpoint — **PLANNED (FR-097)**
- [ ] Display the shop’s address, hours, and contact details — **PARTIAL (FR-103):** `business_settings` schema has address/phone/hours columns, but the frontend never reads or displays them

## Phase 9 — Testing and quality

- [X] ESLint runs on the frontend — **0 errors, 1 pre-existing `react-hooks/exhaustive-deps` warning in `hooks/useApi.js`** (re-run during this audit)
- [ ] Production build succeeds — **STALE:** `frontend/dist` predates the v2 migration (built 13:39, migration landed ~16:00–17:47 same day); rebuild and re-verify
- [ ] Manual API smoke checks for orders, status, payment, reports, and tracking — **STALE (v1-era):** spot probes during this audit found v2 regressions (quote add-ons `400`); full re-run needed after fixes
- [ ] Manual responsive QA at 1440, 1024, and 390 px in light and dark schemes — **STALE (v1-era):** re-run after the layout fixes
- [ ] Manual print QA for the claim stub (148 × 105 mm) and the A4 report — **STALE (v1-era):** re-run after intake fixes
- [ ] Unit tests for pricing, change, status transitions, and dates — **PLANNED:** no unit test files exist
- [ ] API integration tests against a test database — **PLANNED**
- [ ] Component tests for forms, filters, and drawers — **PLANNED:** no component-test setup (only Playwright)
- [ ] End-to-end test of intake → ready → claimed → tracking — **PARTIAL:** Playwright suite `frontend/tests/auth-flow.spec.js` (6 tests: login page, owner/staff login, unauthenticated redirect, logout, create-order attempt) last ran **passed** at 17:47 on 2026-12-11 — but it does not cover status progression or tracking, and the create-order assertions are weak (page heading is visible behind the drawer even if submit fails); `tests/debug.spec.js` is a diagnostic, not a test
- [ ] CI pipeline running lint, build, and tests — **PLANNED:** no `.github/workflows` exist
- [ ] Accessibility audit and keyboard-only pass — **PARTIAL: semantic controls and some `aria-live`, no audit (NFR-006)**
- [ ] User acceptance testing signed off by the shop owner — **PLANNED**

> Backend `npm test` is still a placeholder (`echo "No tests specified"`). The frontend has Playwright (`@playwright/test`) but no `test` script wiring beyond it. See [10-testing-documentation.md](10-testing-documentation.md).

## Phase 10 — Deployment and operations

- [X] Scripted local setup — `npm run install:all`, documented environment file (now including `SESSION_SECRET`)
- [X] Database init and seed scripts — `npm run db:init` now executes `database/schema_v2.sql` (13 tables); `npm run db:seed` uses `seeds_v2.sql`; `backend/scripts/migrate-v2.js` migrates an existing v1 database
- [X] Backend environment template without secrets — `backend/.env.example`
- [X] Production mode that serves the built SPA and hides error details — `NODE_ENV=production` (note: current `frontend/dist` is stale — rebuild before serving)
- [ ] HTTPS/TLS termination — **PLANNED**
- [ ] Process manager with restart-on-failure — **PLANNED**
- [ ] Automated database backups and a rehearsed restore — **PLANNED**
- [ ] Uptime monitoring on `/health` and error alerting — **PLANNED**
- [ ] Staging environment mirroring production — **PLANNED**
- [ ] End-to-end staging smoke test before release — **PLANNED**

> See [11-deployment-guide.md](11-deployment-guide.md). Do not expose the auth-less-enforcement build publicly until Phases 1–2 regressions and permission enforcement are fixed. Housekeeping: untracked `backend/cookies.txt`, `frontend/debug-login.png`, and `frontend/test-results/` should be gitignored/removed, never committed.

## Phase 11 — Documentation

- [X] Root `README.md` describes the stack, setup, and limitations and links to `docs/` — updated for v2 (auth present-partial, pricing mismatch, `/track` bug)
- [X] Documentation index and status legend — `docs/README.md` (data-model/security lines updated for v2)
- [X] Overview, MVP scope, and numbered functional/non-functional requirements — FR/NFR statuses re-audited against v2 code
- [X] Architecture, database design, and API documentation matching the code — `04`/`05`/`06` updated: 13-table schema, session auth, v2 payloads, unrouted payments endpoints documented as such
- [X] Authentication plan, business processes, and UI/UX design — `07` rewritten from plan to implemented-partial; `08` table name updated
- [X] Testing plan, deployment guide, and future improvements — `10`/`11` updated (Playwright suite, `schema_v2` scripts, `SESSION_SECRET`)
- [X] Status labels distinguish IMPLEMENTED, PARTIALLY IMPLEMENTED, and PLANNED throughout

---

## Next actions

1. **Fix the v2 regressions:** make `computePrice` DB-driven so quote/create work with add-ons and honor DB prices; fix the `/track` layout (choose one `PublicLayout` pattern); fix the orders service filter (`serviceId` end-to-end) and the stale v1 field reads in Dashboard/Reports; replace the drawer's hardcoded `changedBy = 1` with the real user.
2. **Wire payments for real:** register `POST`/`GET /api/orders/:id/payments` (handlers already exist), add a record-payment UI with balance display, and switch reports to payment-date attribution.
3. **Finish Phase 3 hardening:** apply `requireRole`/`requirePermission` to staff routes (starting with reports), add idle-session expiry and login rate-limiting, strip staff `changedBy` from the public tracking payload.
4. **Re-verify and lock in:** rebuild `frontend/dist`, re-run Playwright plus a live authenticated create → status → pay → track pass, add pricing/status unit tests, and wire lint + build + tests into CI.
5. **Management modules:** expose the existing `User`/`Customer`/`Service` model functions through owner-only endpoints + UI (Phases 4–6 remainders).

*Previous “next PR” item (dashboard auto-refresh / stub PDF) remains in [12-future-improvements.md](12-future-improvements.md) §12.1, below the regression fixes above in priority.*
