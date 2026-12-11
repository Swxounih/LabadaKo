# 12 — Future Improvements

This document separates **the next pull request** from **post-MVP enhancements**. The next PR items are the agreed immediate scope; the rest are proposals that need a decision. Nothing here is implemented unless explicitly marked.

## 12.1 Next PR (agreed scope, not yet implemented)

### 12.1.1 Auto-update the dashboard after claim-stub create/print

**Problem:** creating an order or printing a stub updates the Orders view, but an already-open dashboard keeps stale counts until the staff member clicks refresh or reloads.

**Goal:** after the intake drawer creates an order and after a stub is printed, the dashboard reflects the new order without a manual refresh.

**Approach (recommended):**

- Centralize a lightweight invalidation signal. Options, in order of preference:
  1. A small shared refresh counter/context (`useSyncExternalStore` or a context with a `bump()` function) that `Dashboard` subscribes to via `useApi`’s dependency list.
  2. Re-fetch on window focus and on navigation back to the dashboard as a safety net.
  3. Only if a real need appears later, add polling or server-sent events. WebSockets are overkill for one counter.
- Fire the signal on successful order creation and on the print action.
- Keep the manual refresh button; it stays useful for a second terminal.

**Acceptance criteria:**

- Creating an order from the dashboard updates today’s orders/sales and the pipeline without a page reload.
- Printing a stub does not change totals (printing is not a data change) but must not throw or double-count.
- Existing manual refresh still works; no new lint errors; build passes.
- No polling loop by default.

**Files likely touched:** `frontend/src/hooks/useApi.js`, a new small shared store/context, `frontend/src/pages/Dashboard.jsx`, `frontend/src/components/orders/OrderIntakeDrawer.jsx`, `frontend/src/components/orders/ClaimStub.jsx` or the detail drawer’s print handler.

### 12.1.2 Download the claim stub as a PDF instead of using the OS print dialog

**Problem:** “Print stub” opens the browser’s print dialog. On machines without a receipt printer or with an awkward paper setup, staff cannot produce a clean file, and the flow depends on OS/printer configuration.

**Goal:** produce the claim stub as a downloadable PDF from the browser, with the browser print dialog remaining available as an option.

**Approach (recommended):**

- Generate the PDF client-side from the existing stub markup rather than duplicating layout.
  - `html2canvas` + `jsPDF`: captures the rendered stub, so print CSS and fonts stay consistent.
  - Or `jspdf` with explicit drawing plus a shared layout module, which gives crisper text but duplicates layout logic.
- Recommended: `html2canvas` + `jsPDF`, sized to the stub’s `148 × 105 mm` format, at 2× scale for legibility.
- Keep the current CSS `@page` print path. Replace the single button with **Download PDF** and **Print**, or a small menu.
- Name the file by claim number, e.g. `LS-20261211-0001.pdf`.
- Handle failures with a visible inline error and a fallback to printing.

**Acceptance criteria:**

- The downloaded PDF contains exactly the stub (no navigation, no background chrome) at the right aspect ratio.
- Claim number, customer, service, weight, add-ons, total, payment state, and received date are legible.
- Works in current Chrome/Edge; no new console errors.
- No receipt-printer hardware dependency is introduced.
- Build and lint pass; bundle-size increase is noted.

**Files likely touched:** `frontend/src/components/orders/ClaimStub.jsx`, the print handler in `frontend/src/components/orders/OrderDetailDrawer.jsx`, `frontend/package.json` (two new dependencies), and possibly `frontend/src/index.css` for print-only refinements.

### 12.1.3 Documentation follow-up

- Update [09-ui-ux-design.md](09-ui-ux-design.md) print section and [02-mvp-scope.md](02-mvp-scope.md) limitations once the PDF flow lands.
- Tick the corresponding checklist items in [MVP-CHECKLIST.md](MVP-CHECKLIST.md).

## 12.2 Highest-priority post-MVP work (PLANNED)

### 12.2.1 Authentication and roles

Blocks any real deployment. See [07-authentication-authorization.md](07-authentication-authorization.md).

- `users` table, password hashing, login/logout, sessions.
- `OWNER` and `EMPLOYEE` roles with a confirmed permission matrix.
- Protected API routes and frontend route guards.
- Employee CRUD and deactivation.
- Login attempt rate limiting and audit logging.

### 12.2.2 Payment records

The boolean `paid` flag cannot express a down payment or a method.

- `payments` table: order, amount, method, reference, timestamp, recorded-by.
- Partial payments with a running balance.
- Payment history in the detail drawer.
- Receipt generation separate from the claim stub.
- Reconcile “collected” in reports by payment date, not the order flag.

### 12.2.3 Customers

- `customers` table with unique-ish phone matching and a display name.
- Order links to `customer_id` while keeping a name/phone snapshot at order time.
- Search and autocomplete during intake.
- Duplicate warning for likely repeats.

### 12.2.4 Service catalog management

- `services` table seeded from the current constants.
- Owner-only screen to edit prices and toggle availability.
- Pricing reads the database with a cached fallback.

### 12.2.5 Expected completion date

- Add `expected_at` (and optionally `promised_at`) to orders.
- Show it on the claim stub, detail drawer, tracking page, and dashboard.
- Use it for “overdue” instead of a fixed 24-hour threshold.

## 12.3 Reliability and correctness

| Item | Why | Priority |
|---|---|---|
| Wrap status change + history insert in a transaction | Prevent a partial audit trail | High |
| Retry or sequence claim numbers | Avoid `409` on simultaneous intake | High |
| Derive claim prefix from Asia/Manila, not UTC | Midnight date mismatch | Medium |
| Map pricing/domain errors to `400` instead of `500` | Correct contract and clearer UI errors | Medium |
| Remove the unused `getAllStatuses` import in `pricingService.js` | Dead code, confusing | Low |
| Add `updated_at` and user attribution columns | Auditability | Medium (after auth) |
| Centralize order pricing recalculation if editing is added | Prevent drift | Later |

## 12.4 Testing and quality

- Unit tests for pricing, change, status transitions, and date helpers (first).
- API integration tests against a dedicated test database.
- Playwright happy path: intake → washing → ready → claimed → tracking.
- CI pipeline running lint, build, and tests on every pull request.
- Accessibility audit (axe) and keyboard-only pass.

See [10-testing-documentation.md](10-testing-documentation.md).

## 12.5 Operations

- HTTPS, reverse proxy, and process manager runbook.
- Nightly database backups with a rehearsed restore.
- Uptime monitoring on `/health` and error alerting.
- Structured logging with request IDs.
- Rate limiting on public tracking and login.
- Staging environment that mirrors production.

## 12.6 Product enhancements (post-MVP, needs business sign-off)

| Enhancement | Value | Notes |
|---|---|---|
| SMS or email pickup notice | Fewer unclaimed bags | Requires a provider and consent |
| Customer self-service booking | Less counter time | Conflicts with “no online ordering” MVP scope; revisit later |
| Pickup and delivery scheduling | New revenue stream | Needs routes, fees, and rider assignment |
| Loyalty or repeat-customer discounts | Retention | Requires customer records first |
| Drying/folding as separate statuses | More accurate tracking | Confirm whether the shop wants this granularity |
| Cancellations and refunds | Handle mistakes | Needs a reason, audit trail, and payment records |
| Barcode/QR claim stubs | Faster lookup | Camera hardware; optional |
| Multi-branch support | Growth | Large schema and auth change |
| Shift and cash-drawer reconciliation | Cash accountability | Depends on payment records |
| Receipt printer / cash drawer integration | Counter speed | Hardware-specific; not a web-only solution |

## 12.7 Explicit non-goals

These stay out unless the MVP is stable and the business asks:

- Full accounting, tax filing, and payroll.
- Inventory and consumables forecasting.
- Native mobile apps.
- Microservices, GraphQL, or event streaming for a single shop.

## 12.8 Suggested order of work

1. **Next PR:** dashboard auto-refresh + PDF stub download (Section 12.1).
2. Authentication and roles.
3. Payment records and receipts.
4. Customer records.
5. Automated tests and CI alongside steps 2–4.
6. Expected completion date and notifications.
7. Service management and operational tooling.
