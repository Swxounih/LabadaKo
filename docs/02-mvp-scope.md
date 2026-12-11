# 02 — MVP Scope

This document defines the boundary of the LabadaKo MVP. It separates the **target MVP** from what is **already built**, so the checklist and requirements stay honest.

## 2.1 MVP objectives

1. Run a complete walk-in laundry transaction digitally: intake → price → claim stub → wash → ready → pickup → paid.
2. Replace manual daily sales and receivable tallies with a report generated from order records.
3. Allow customers to check order status with only a claim number.
4. Keep the interface usable on a counter desktop, a tablet, and a phone.
5. Establish a secure baseline for staff access before real shop data is stored.

## 2.2 User roles

| Role | MVP target | Current status |
|---|---|---|
| **Owner / Admin** | Full access: dashboard, orders, reports, employees, services, payments, settings | Not separated; no accounts or permissions |
| **Employee** | Assigned operational access: order intake, permitted status updates, authorized payments, customer lookup | Not separated; every staff route is open |
| **Customer** | No account; public tracking by claim number | Implemented |

Role permissions are seeded in the database (`OWNER` = all, `EMPLOYEE` = operational subset; see [07-authentication-authorization.md](07-authentication-authorization.md)), but enforcement has not been applied to any route yet — the matrix must still be confirmed against the business before `requirePermission` checks are wired in.

## 2.3 MVP feature boundary

### Included and implemented

| Area | Feature | Evidence |
|---|---|---|
| Orders | Create order with customer, service, weight, add-ons, rush, notes, upfront payment | `POST /api/orders`, intake drawer |
| Pricing | Per-kg rates, 3 kg minimum, add-on prices, 25% rush fee | `backend/src/utils/pricing.js` (hardcoded rates — DB catalog not yet used for computation; add-on orders currently fail) |
| Claim stub | Unique `LS-YYYYMMDD-NNNN` number, printable stub | `ClaimStub.jsx`, `Order.js` |
| Workflow | received → washing → ready → claimed, one step at a time | `backend/src/utils/status.js` |
| Audit | Status history and ready/claimed timestamps | `order_status_history`, `Order.js` |
| Authentication | Login page, session cookie, route guards, bcrypt hashes | `POST /api/auth/login`, `Login.jsx`, `RequireAuth`, `requireAuth` middleware |
| Orders UI | Search, status tabs, service/payment/rush filters, sort, pagination | `pages/Orders.jsx` |
| Dashboard | Today’s totals, pipeline, attention items, 7-day trend, latest orders | `pages/Dashboard.jsx` |
| Reports | Date-range sales, comparison, service mix, daily detail, unclaimed shelf, CSV, print | `pages/Reports.jsx`, `/api/reports/*` |
| Public site | Landing page with services and prices | `pages/Landing.jsx` |
| Tracking | Claim-number lookup with status, amount, and partial privacy | `pages/Tracking.jsx`, `/api/track/:claimNo` |
| Payment | Mark an order fully paid at intake or later | `paid` flag, `PATCH /api/orders/:id/pay` |

### Included but only partially implemented

| Area | What exists | What remains |
|---|---|---|
| Authentication | Login/logout/session, bcrypt hashing, route guards | Idle-session expiry, login rate-limiting, durable session store |
| Authorization | Roles + permission matrix seeded in DB; middleware written | **Enforce** permission checks (403) on routes; reports OWNER-only decision |
| Employee management | `User` model CRUD + deactivation-blocks-login | Endpoints + admin UI for create/list/edit/deactivate |
| Customer management | `customers` table + model; walk-in snapshot per order | Endpoints/UI to maintain, search, reuse customers; duplicate warnings |
| Service management | Services/add-ons stored in DB, served by catalog endpoint | Admin endpoints/UI; make pricing computation read DB prices (currently hardcoded) |
| Payments | Boolean `paid`; `payments` table + record logic exist but **routes not registered** | Register payment endpoints + UI, partial payments/balance, methods/references, receipts |
| Order lifecycle | Four statuses | Decide whether drying/folding/cancelled are needed |
| Notifications | Nothing | SMS/email pickup notices |
| Testing | ESLint, Playwright auth-flow suite, manual checks (build dist is stale) | Backend unit/API tests, component tests, fuller E2E lifecycle coverage, CI |
| Deployment | Local development only | Production environment, backups, monitoring |

### Explicitly excluded from the MVP

- Customer self-service ordering or online booking
- Delivery scheduling and rider assignment
- Loyalty points, promotions, and gift cards
- Multi-branch tenancy and consolidated reporting
- Inventory or consumables tracking
- Payroll, full accounting, and tax filing
- Native iOS/Android applications
- Hardware integration for receipt printers, scales, or cash drawers

These may be revisited after the MVP is stable; see [12-future-improvements.md](12-future-improvements.md).

## 2.4 MVP limitations (accepted for now)

1. **Authentication without authorization enforcement.** Staff pages/endpoints require login, but any authenticated employee reaches everything (including reports); login is not rate-limited. Do not deploy to the public internet in this state.
2. **One shared dashboard.** Owner and employee see the same screen.
3. **Walk-in-first customers.** The registry table/model exist but intake always records walk-ins on the order; duplicates and inconsistent phone formats remain possible.
4. **DB prices ignored by computation.** Services/add-ons live in the database, but quotes/totals still use hardcoded constants — changing a DB price changes the displayed catalog, not the charged price. Add-on orders currently fail outright.
5. **Boolean payment only (in effect).** The `payments` table/logic exist but are unrouted; the system still cannot represent a down payment or a split payment through the UI/API.
6. **No expected completion time.** Tracking shows status and timestamps, not a promised pickup time.
7. **Browser printing.** The claim stub uses the operating system print dialog; there is no direct PDF download or receipt printer support yet.
8. **Manual refresh.** Creating and printing a stub does not push updates to an already-open dashboard.
9. **No rate limiting anywhere.** Login can be brute-forced and public tracking enumerated.
10. **Thin automated tests.** A Playwright auth suite exists; no backend unit/API tests, no CI, and the committed production build predates v2.

## 2.5 MVP completion criteria

The MVP is complete when all of the following are true:

- [ ] An Owner/Admin can log in and an Employee can log in with a restricted role. *(Both roles can log in today; the “restricted” part is not enforced yet.)*
- [x] Unauthenticated users cannot access staff pages or write API endpoints. *(Login guards + `requireAuth` 401s are in place.)*
- [ ] Employees can be created, edited, deactivated, and assigned roles.
- [ ] Customers can be recorded once and reused across orders.
- [ ] Services and prices can be managed without a code deploy.
- [ ] Orders support the full agreed lifecycle, including cancellation if approved.
- [ ] Payments record amount, method, and balance, with a receipt.
- [ ] Dashboard and reports refresh after a change without a manual browser refresh.
- [ ] Public tracking exposes only safe fields and is rate-limited.
- [ ] Automated tests cover the pricing rules, status transitions, API contract, and critical UI flows.
- [ ] A production deployment is documented, backed up, and smoke-tested.

The live status of these criteria is tracked in [MVP-CHECKLIST.md](MVP-CHECKLIST.md).
