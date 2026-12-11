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

Role permissions are not final. The matrix in [07-authentication-authorization.md](07-authentication-authorization.md) is a proposal and must be approved before implementation.

## 2.3 MVP feature boundary

### Included and implemented

| Area | Feature | Evidence |
|---|---|---|
| Orders | Create order with customer, service, weight, add-ons, rush, notes, upfront payment | `POST /api/orders`, intake drawer |
| Pricing | Per-kg rates, 3 kg minimum, add-on prices, 25% rush fee | `backend/src/utils/pricing.js` |
| Claim stub | Unique `LS-YYYYMMDD-NNNN` number, printable stub | `ClaimStub.jsx`, `Order.js` |
| Workflow | received → washing → ready → claimed, one step at a time | `backend/src/utils/status.js` |
| Audit | Status history and ready/claimed timestamps | `status_history`, `Order.js` |
| Orders UI | Search, status tabs, service/payment/rush filters, sort, pagination | `pages/Orders.jsx` |
| Dashboard | Today’s totals, pipeline, attention items, 7-day trend, latest orders | `pages/Dashboard.jsx` |
| Reports | Date-range sales, comparison, service mix, daily detail, unclaimed shelf, CSV, print | `pages/Reports.jsx`, `/api/reports/*` |
| Public site | Landing page with services and prices | `pages/Landing.jsx` |
| Tracking | Claim-number lookup with status, amount, and partial privacy | `pages/Tracking.jsx`, `/api/track/:claimNo` |
| Payment | Mark an order fully paid at intake or later | `paid` flag, `PATCH /api/orders/:id/pay` |

### Included but only partially implemented

| Area | What exists | What remains |
|---|---|---|
| Authentication | Nothing | Login, logout, sessions/tokens, password hashing, middleware |
| Authorization | Nothing | Role definitions, permission checks, protected routes |
| Employee management | Nothing | CRUD, role assignment, deactivation |
| Customer management | Name and phone stored per order | Customer records, search, update, walk-in history |
| Service management | Hardcoded catalog endpoint | Create/edit/deactivate services and prices in the database |
| Payments | Boolean `paid` | Amount paid, method, partial payments, payment history, receipts |
| Order lifecycle | Four statuses | Decide whether drying/folding/cancelled are needed |
| Notifications | Nothing | SMS/email pickup notices |
| Testing | Manual checks, lint, build | Automated unit, integration, API, and E2E tests |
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

1. **No security boundary.** Staff pages and write endpoints are open. Do not deploy to the public internet in this state.
2. **One shared dashboard.** Owner and employee see the same screen.
3. **Free-text customers.** Duplicate names and inconsistent phone formats are possible.
4. **Hardcoded services and prices.** Changing a price requires a code change and restart.
5. **Boolean payment only.** The system cannot represent a down payment or a split payment.
6. **No expected completion time.** Tracking shows status and timestamps, not a promised pickup time.
7. **Browser printing.** The claim stub uses the operating system print dialog; there is no direct PDF download or receipt printer support yet.
8. **Manual refresh.** Creating and printing a stub does not push updates to an already-open dashboard.
9. **No rate limiting.** Public tracking can be queried repeatedly.
10. **No automated test suite.**

## 2.5 MVP completion criteria

The MVP is complete when all of the following are true:

- [ ] An Owner/Admin can log in and an Employee can log in with a restricted role.
- [ ] Unauthenticated users cannot access staff pages or write API endpoints.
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
