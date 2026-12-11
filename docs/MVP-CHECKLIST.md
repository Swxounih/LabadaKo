# MVP Checklist

**Rule:** an item is checked only when the repository contains working evidence. Partial work stays unchecked with a note. Requirements are traced in [03-functional-requirements.md](03-functional-requirements.md).

**Last reviewed:** 2026-12-11 (v2 migration + management modules + Wave 1/2 fix waves, same day)

## Progress summary

| Phase                               | Done         | Total         | Status                               |
| ----------------------------------- | ------------ | ------------- | ------------------------------------ |
| 1. Core order management            | 10           | 12            | Intake/pricing/filter fixed and live-verified |
| 2. Status workflow and payments     | 10           | 13            | Pay-before-release gate; full-settlement payments only (receipts/refunds remain) |
| 3. Authentication and authorization | 9            | 11            | Owner routes enforced; idle expiry & rate-limiting missing |
| 4. Employee management              | 5            | 6             | CRUD + deactivation work; contact fields don't exist |
| 5. Customer management              | 6            | 6             | Registry CRUD + intake linking + phone duplicate warning |
| 6. Service and pricing management   | 7            | 7             | DB catalog, DB-driven pricing, admin CRUD |
| 7. Reports and analytics            | 9            | 10            | Implemented; collections still flag-derived |
| 8. Public website and tracking      | 5            | 8             | Tracking page fixed; shop info display missing |
| 9. Testing and quality              | 3            | 12            | Lint + build + pricing unit tests; QA/CI/UAT pending |
| 10. Deployment and operations       | 4            | 10            | Local only |
| 11. Documentation                   | 7            | 7             | Updated for management modules + fix waves |
| **Total**                           | **75**       | **102**       | **74% of the full MVP target**       |

**Reading this correctly:** the v2 regressions found in the morning audit (add-on pricing `400`s, blank `/track`, broken service filter, unreachable payments) are fixed and were verified live the same day, including DB-driven pricing, owner-route `403`s, and partial→full payment recording with overpay rejection. What remains is concentrated in hardening (session expiry, rate limits, reports-by-payment-date), receipts/refunds, public-site shop info, automated test breadth/CI, and production operations.

---

## Phase 1 — Core order management

- [X] Create an order with customer name and optional phone — `POST /api/orders`, `OrderIntakeDrawer.jsx` (live-verified create with add-ons, 201)
- [X] Capture service, weight, add-ons, rush flag, upfront payment, and notes
- [X] Calculate prices on the server (rates, 3 kg minimum, add-ons, 25% rush) — **DB-driven** in `utils/pricing.js` (catalog rate/min-kg/add-on prices passed in; live-verified: `wash_dry` ₱70/kg from DB)
- [X] Show a live quote before saving — `POST /api/quote` (live-verified with flat + percent add-ons and dynamically created services)
- [X] Generate a unique claim number in `LS-YYYYMMDD-NNNN` format — `Order.js`
- [X] Render a printable claim stub — `ClaimStub.jsx` (browser print only; print QA still v1-era)
- [X] List orders with pagination — `GET /api/orders`
- [X] Search by claim number, customer name, phone, or middle name — plus QR scan from the claim stub (Orders page Scan button → opens the order directly; stub QR encodes the tracking URL)
- [X] Filter by status, service, payment, and rush; sort by newest, oldest, total, or waiting — open rush orders prioritized first in All + Newest (claimed rush returns to chronological) — service filter fixed end-to-end via `serviceId` (live-verified)
- [X] Show order detail with price breakdown and status history — `GET /api/orders/:id` (now also returns `payments` + `paidAmount`)
- [ ] Edit permitted order fields after creation — **PLANNED (FR-048)**
- [ ] Cancel an order with a reason — **PLANNED, awaiting lifecycle decision (FR-049)**

## Phase 2 — Status workflow and payments

- [X] Support `received`, `washing`, `ready`, `claimed` — `backend/src/utils/status.js`
- [X] Allow only the next status; reject skips and reversals
- [X] Append an `order_status_history` row for every transition (with `changed_by`)
- [X] Set `ready_at` when an order becomes ready
- [X] Set `claimed_at` when an order is claimed
- [ ] Set `paid = 1` automatically when claimed — **REPLACED by pay-before-release gate (2026-12-11):** claiming is blocked (`400`) until recorded payments cover the total; legacy flagged orders grandfathered (live-verified)
- [X] Mark an order fully paid at intake (upfront tendered amount recorded atomically as a payment row on create, with change computed server-side)
- [X] Mark an order fully paid later — now via `POST /api/orders/:id/payments` (drawer defaults to remaining balance); legacy `PATCH /:id/pay` retained
- [X] Show a four-step progress timeline with timestamps in the detail drawer
- [X] Record the amount actually paid — `payments` rows via the registered payments endpoint, incl. tendered amount + server-computed change (live-verified partial + full)
- [ ] Support partial payments and show a remaining balance — **REMOVED by policy (2026-12-11):** every recording must settle the remaining balance in full (drawer amount is read-only remaining; server rejects lesser/over amounts). Remaining balance is still displayed (Paid amount/Balance); historical partial rows remain readable and completable with a final full-remaining payment
- [X] Record a payment method and reference, with payment history — method select (cash/ewallet/bank_transfer/card/other), optional reference, history rendered in the drawer (note: reference is staff-entered, not system-generated)
- [ ] Produce a payment receipt and support refunds — **PLANNED (FR-076)**

> Note: order creation writes order + add-ons + initial history in one transaction. Status advances still write update + history as separate statements (NFR-009 residual).

## Phase 3 — Authentication and authorization

- [X] Create a `users` table with a password hash, role, and active flag — `database/schema_v2.sql`
- [X] Provide login (`POST /api/auth/login`) and a login page — Playwright-verified
- [X] Provide logout that invalidates the session (cookie-name bug in `clearCookie` remains, session itself is destroyed)
- [ ] Manage sessions or tokens with idle and absolute expiry — **PARTIAL (FR-005):** 8-hour cookie `maxAge`; no idle timeout; in-memory store
- [X] Hash passwords with bcrypt (bcryptjs, cost 12)
- [X] Require authentication on every staff endpoint and return `401`
- [X] Define `OWNER` and `EMPLOYEE` roles with a confirmed permission matrix — seeded in `seeds_v2.sql`
- [X] Enforce permissions and return `403` — **for OWNER-only routes:** `/api/employees` and `/api/settings` now sit behind `requireRole('OWNER')` (live-verified staff `403` vs owner `200`), mirrored by the frontend `RequireOwner` guard. Reports remain all-staff pending the business decision; services management remains all-authenticated by design choice
- [X] Guard staff frontend routes and redirect to `/login`
- [ ] Rate-limit login attempts and record failures — **PLANNED:** still no limiter or failure recording anywhere
- [X] Record which user created or changed an order — `orders.user_id`, `changed_by` (drawer hardcoded `1` fallback removed; signed-in user required)

> **Remaining gaps:** idle-session expiry, login rate-limiting/recording, reports role decision, durable session store. See [07-authentication-authorization.md](07-authentication-authorization.md).

## Phase 4 — Employee management

- [X] Create an employee account (Owner/Admin) — endpoint + page; backend now OWNER-enforced
- [X] List and search employee accounts
- [ ] Edit an employee’s name, contact details, and role — **PARTIAL (FR-012):** name/role/active editable by owner, and every user can now edit their own name + change their own password from Profile (current password required); staff password *recovery* is owner-reset only (Employees → Reset password). Still missing: email/phone contact fields on `users`
- [X] Deactivate and reactivate an account — `active` toggle in the employee edit form
- [X] Block deactivated employees from logging in
- [X] Keep historical orders attributed to deactivated employees

## Phase 5 — Customer management

- [X] Store a customer name and optional phone on each order — linked customer or `walkin_*` snapshot
- [X] Support walk-in customers with no account
- [X] Maintain a reusable `customers` record separate from orders — CRUD page + endpoints, now linked from intake (`customerId`)
- [X] Search customers by name or phone — customers page search + intake search + `findByPhone`
- [X] Update customer contact details — edit form (phone/email/address/notes)
- [X] Warn staff about a likely duplicate customer — phone-blur check in intake warns when the phone already exists, with one-click “use existing customer” (phone-based detection; name-similarity matching not implemented)

## Phase 6 — Service and pricing management

- [X] Expose available services and per-kg prices — `GET /api/services`
- [X] Expose add-ons and flat prices (catalog also has a percent-type add-on)
- [X] Bill a minimum of 3 kg per load — now per-service `min_kg` from the DB (global default 3)
- [X] Add a 25% rush surcharge to the base price
- [X] Treat the server as the pricing authority; the client only displays quotes
- [X] Store services and prices in the database — and computation now **reads them** (DB-driven `computePrice`, unit-tested)
- [X] Let the Owner/Admin create and edit services and prices without a deploy — admin endpoints + Services page (tabs for services/add-ons, flat/percent types, active toggles). Note: services management is intentionally available to all authenticated staff (matches sidebar); only employees/settings are OWNER-restricted

## Phase 7 — Reports and analytics

- [X] Produce a daily sales report — `GET /api/reports/daily`
- [X] Produce a sales report for a custom date range — `GET /api/reports/range`
- [X] Report orders, kilos, sales, collected, receivable, and average ticket
- [X] Compare a period with the preceding equal-length period — `compare=1`
- [X] Break sales down by service
- [X] Break sales down by day, including days with no orders
- [X] List ready-but-unclaimed orders with days waiting — `GET /api/reports/unclaimed` (frontend table/CSV now read nested v2 customer/service)
- [X] Export report data as CSV and print the report
- [X] Summarize today, yesterday, the week, and the status pipeline on the dashboard — `GET /api/orders/stats` (latest-orders list now reads nested v2 fields)
- [ ] Attribute collections by payment date — **PARTIAL:** payments are now recorded with timestamps, but reports/stats still derive “collected” from the `paid` flag on the order's creation date

## Phase 8 — Public website and tracking

- [X] Describe the shop and list services with prices — `pages/Landing.jsx` (note: prices still hardcoded in the page and diverge from DB)
- [X] Look up an order by claim number without logging in — `GET /api/track/:claimNo` (live status via SSE on the tracking page and order drawer)
- [X] Return only safe fields (first name, service label, weight, total, paid, status, timestamps, history) — staff `changedBy` now stripped from public history (live-verified)
- [X] Reject malformed claim numbers with `400` and unknown claims with `404`
- [X] Show a four-step progress indicator with status messages — `pages/Tracking.jsx` blank-page bug fixed (removed the redundant shared-layout wrapper; App-level outlet layout renders it)
- [ ] Show an expected completion date — **PLANNED (FR-096)**
- [ ] Rate-limit the tracking endpoint — **PLANNED (FR-097)**
- [ ] Display the shop’s address, hours, and contact details — **PARTIAL (FR-103):** data is maintainable in Settings and served by `GET /api/settings`, but the public site does not display it yet (also: settings *hours* now persist correctly after the flattening fix)

## Phase 9 — Testing and quality

- [X] ESLint runs on the frontend — **0 errors, 1 pre-existing warning** (`hooks/useApi.js`); the Settings warning was fixed
- [X] Production build succeeds — rebuilt and verified 2026-12-11 (2267 modules; previous stale `dist` replaced)
- [X] Manual API smoke checks for orders, status, payment, reports, and tracking — re-run live during the fix waves (quote pricing, owner 403s, settings round-trip, partial/overpay/full payments, service filter, tracking payload, customer endpoints)
- [ ] Manual responsive QA at 1440, 1024, and 390 px in light and dark schemes — **STALE (v1-era):** re-run, especially new management pages
- [ ] Manual print QA for the claim stub (148 × 105 mm) and the A4 report — **STALE (v1-era)**
- [ ] Unit tests for pricing, change, status transitions, and dates — **PARTIAL:** `backend/tests/pricing.test.js` (10 tests: DB-driven pricing incl. percent add-ons, per-service minimums, change) passes via `npm test` (`node --test`); status-machine and date helpers still untested
- [ ] API integration tests against a test database — **PLANNED**
- [ ] Component tests for forms, filters, and drawers — **PLANNED**
- [ ] End-to-end test of intake → ready → claimed → tracking — **PARTIAL:** Playwright `auth-flow.spec.js` (login/redirect/logout/create attempt) exists and last ran passed; lifecycle-to-tracking coverage and stronger create assertions still needed; new management pages uncovered
- [ ] CI pipeline running lint, build, and tests — **PLANNED:** no `.github/workflows` exist
- [ ] Accessibility audit and keyboard-only pass — **PARTIAL: semantic controls and some `aria-live`, no audit (NFR-006)**
- [ ] User acceptance testing signed off by the shop owner — **PLANNED**

> See [10-testing-documentation.md](10-testing-documentation.md). Backend `npm test` now runs the node:test pricing suite; frontend has Playwright only.

## Phase 10 — Deployment and operations

- [X] Scripted local setup — `npm run install:all`, documented environment file (incl. `SESSION_SECRET`)
- [X] Database init and seed scripts — `npm run db:init` (`schema_v2.sql`), `db:seed` (`seeds_v2.sql`), `migrate-v2.js` for v1 DBs
- [X] Backend environment template without secrets — `backend/.env.example`
- [X] Production mode that serves the built SPA and hides error details — `NODE_ENV=production` (dist rebuilt 2026-12-11)
- [ ] HTTPS/TLS termination — **PLANNED**
- [ ] Process manager with restart-on-failure — **PLANNED**
- [ ] Automated database backups and a rehearsed restore — **PLANNED**
- [ ] Uptime monitoring on `/health` and error alerting — **PLANNED**
- [ ] Staging environment mirroring production — **PLANNED**
- [ ] End-to-end staging smoke test before release — **PLANNED**

> See [11-deployment-guide.md](11-deployment-guide.md). Session/debug artifacts (`cookies*.txt`, `test-results/`, `debug-login.png`) are gitignored — keep it that way; delete local cookie jars containing session cookies. Dev-DB test rows created during verification (`TEST` service/add-on, Wave test customer/order) should be cleaned before any shared deployment.

## Phase 11 — Documentation

- [X] Root `README.md` describes the stack, setup, and limitations and links to `docs/` — updated for management modules + fix waves
- [X] Documentation index and status legend — `docs/README.md`
- [X] Overview, MVP scope, and numbered functional/non-functional requirements — statuses re-audited (payments, customers, employees, services, auth enforcement)
- [X] Architecture, database design, and API documentation matching the code — `04`/`05`/`06` updated (routed payments, DB-driven pricing, owner enforcement, intake linking)
- [X] Authentication plan, business processes, and UI/UX design — `07` enforcement status, `08` attribution note
- [X] Testing plan, deployment guide, and future improvements — `10` (unit tests, lint/build state), `11` (owner enforcement, artifact hygiene)
- [X] Status labels distinguish IMPLEMENTED, PARTIALLY IMPLEMENTED, and PLANNED throughout

---

## Next actions

1. **Reports by payment date:** derive collected/receivable from `payments.created_at` sums in reportService/dashboard stats now that payments are recorded.
2. **Harden auth:** apply the reports role decision (OWNER-only or all-staff), add idle-session expiry + login rate-limiting/failure recording, fix the logout cookie name, move sessions to a durable store.
3. **Public site:** render shop address/hours/contact from `GET /api/settings` and drive landing prices from the catalog API instead of hardcoded values.
4. **Testing:** status-machine/date unit tests, API integration tests, Playwright lifecycle (intake → ready → claimed → tracking) + management-page coverage with persistence assertions, CI running lint/build/unit/e2e, responsive/print re-QA, UAT sign-off.
5. **Payments completion:** transaction receipts and refunds (FR-076); consider server-generated payment references.
6. **Order lifecycle:** edit permitted fields (FR-048) and cancellation with reason (FR-049) decisions.

*Earlier “next PR” item (dashboard auto-refresh / stub PDF) remains in [12-future-improvements.md](12-future-improvements.md) §12.1.*
