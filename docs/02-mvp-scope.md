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
| Pricing | Per-kg rates, per-service minimum kg, add-on prices (flat/percent), 25% rush fee | `backend/src/utils/pricing.js` (`computePrice` fed by DB catalog rows) |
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
| Authorization | Roles + matrix seeded; OWNER enforcement live on employees/settings (403) | Reports OWNER-only decision; `requirePermission` per-route rollout |
| Employee management | Full CRUD endpoints + page, deactivation blocks login | Contact-detail fields (none exist on `users`) + change-password UI |
| Customer management | Registry CRUD, search, intake linking + phone duplicate warning | (Done at MVP level; name-similarity matching beyond exact phone) |
| Service management | Admin CRUD endpoints/pages; pricing computation reads DB prices | (Done; services admin intentionally all-staff, not OWNER-restricted) |
| Payments | Recorded end-to-end (partial/full, method/reference, history, overpay rejection) | Receipts, refunds, reports attributed by payment date |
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

1. **Partial authorization.** Employees/settings are OWNER-enforced, but reports are open to any authenticated user and there is no login rate-limiting or idle-session expiry. Do not deploy to the public internet in this state.
2. **One shared dashboard.** Owner and employee see the same screen (management pages differ by role in the sidebar).
3. **Duplicate detection is phone-based.** Intake links registered customers and warns on an existing phone number, but name-similarity duplicates are not detected and walk-ins remain the default path.
4. **Landing prices are static.** Backend pricing is DB-driven, but the public landing page still shows hardcoded prices that can drift from the catalog; shop address/hours/contact are maintainable in Settings yet not displayed publicly.
5. **Payments recorded, reporting lags.** Amount/method/reference/partial payments are recorded end-to-end, but there are no receipts/refunds and reports still derive “collected” from the `paid` flag rather than payment dates.
6. **No expected completion time.** Tracking shows status and timestamps, not a promised pickup time.
7. **Browser printing.** The claim stub uses the operating system print dialog; there is no direct PDF download or receipt printer support yet.
8. **Manual refresh.** Creating and printing a stub does not push updates to an already-open dashboard.
9. **No rate limiting anywhere.** Login can be brute-forced and public tracking enumerated.
10. **Thin automated tests.** Pricing unit tests (10 passing) and a Playwright auth suite exist; no API/component tests, no CI, and responsive/print QA is v1-era stale.

## 2.5 MVP completion criteria

The MVP is complete when all of the following are true:

- [x] An Owner/Admin can log in and an Employee can log in with a restricted role. *(Restricted OWNER routes enforced; reports role decision still pending.)*
- [x] Unauthenticated users cannot access staff pages or write API endpoints. *(Login guards + `requireAuth` 401s are in place.)*
- [x] Employees can be created, edited, deactivated, and assigned roles.
- [x] Customers can be recorded once and reused across orders.
- [x] Services and prices can be managed without a code deploy. *(And computation now reads DB prices.)*
- [ ] Orders support the full agreed lifecycle, including cancellation if approved.
- [ ] Payments record amount, method, and balance, with a receipt.
- [ ] Dashboard and reports refresh after a change without a manual browser refresh.
- [ ] Public tracking exposes only safe fields and is rate-limited.
- [ ] Automated tests cover the pricing rules, status transitions, API contract, and critical UI flows.
- [ ] A production deployment is documented, backed up, and smoke-tested.

The live status of these criteria is tracked in [MVP-CHECKLIST.md](MVP-CHECKLIST.md).
