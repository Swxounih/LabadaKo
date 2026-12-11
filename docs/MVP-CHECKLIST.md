# MVP Checklist

**Rule:** an item is checked only when the repository contains working evidence. Partial work stays unchecked with a note. Requirements are traced in [03-functional-requirements.md](03-functional-requirements.md).

**Last reviewed:** 2026-12-11

## Progress summary

| Phase | Done | Total | Status |
|---|---|---|---|
| 1. Core order management | 10 | 12 | Mostly implemented |
| 2. Status workflow and payments | 9 | 13 | Workflow done, payments partial |
| 3. Authentication and authorization | 0 | 11 | Not started (deployment blocker) |
| 4. Employee management | 0 | 6 | Not started |
| 5. Customer management | 2 | 6 | Name/phone on order only |
| 6. Service and pricing management | 5 | 7 | Rules done, catalog hardcoded |
| 7. Reports and analytics | 9 | 10 | Implemented |
| 8. Public website and tracking | 5 | 8 | Tracking done, gaps remain |
| 9. Testing and quality | 5 | 12 | Manual checks only |
| 10. Deployment and operations | 4 | 10 | Local only |
| 11. Documentation | 7 | 7 | Complete for current state |
| **Total** | **56** | **102** | **55% of the full MVP target** |

**Reading this correctly:** the *operational core* (orders, pricing, workflow, reports, tracking) is largely complete. The remaining 45% is concentrated in security, management modules, automated testing, and production operations — the work required before real customer data is safe.

---

## Phase 1 — Core order management

- [x] Create an order with customer name and optional phone — `POST /api/orders`, `OrderIntakeDrawer.jsx`
- [x] Capture service, weight, add-ons, rush flag, upfront payment, and notes
- [x] Calculate prices on the server (rates, 3 kg minimum, add-ons, 25% rush) — `backend/src/utils/pricing.js`
- [x] Show a live quote before saving — `POST /api/quote`
- [x] Generate a unique claim number in `LS-YYYYMMDD-NNNN` format — `Order.js`
- [x] Render a printable claim stub — `ClaimStub.jsx` (browser print only)
- [x] List orders with pagination — `GET /api/orders`
- [x] Search by claim number, customer name, or phone
- [x] Filter by status, service, payment, and rush; sort by newest, oldest, total, or waiting
- [x] Show order detail with price breakdown and status history — `GET /api/orders/:id`
- [ ] Edit permitted order fields after creation — **PLANNED (FR-048)**
- [ ] Cancel an order with a reason — **PLANNED, awaiting lifecycle decision (FR-049)**

## Phase 2 — Status workflow and payments

- [x] Support `received`, `washing`, `ready`, `claimed` — `backend/src/utils/status.js`
- [x] Allow only the next status; reject skips and reversals
- [x] Append a `status_history` row for every transition
- [x] Set `ready_at` when an order becomes ready
- [x] Set `claimed_at` when an order is claimed
- [x] Set `paid = 1` automatically when claimed
- [x] Mark an order fully paid at intake
- [x] Mark an order fully paid later — `PATCH /api/orders/:id/pay`
- [x] Show a four-step progress timeline with timestamps in the detail drawer
- [ ] Record the amount actually paid — **PARTIAL: only a boolean `paid` flag exists (FR-072)**
- [ ] Support partial payments and show a remaining balance — **PLANNED (FR-073)**
- [ ] Record a payment method and reference, with payment history — **PLANNED (FR-074, FR-075)**
- [ ] Produce a payment receipt and support refunds — **PLANNED (FR-076)**

> Note: state changes and their history rows are written as separate statements, not in one transaction. A mid-operation failure could leave an audit gap (NFR-009).

## Phase 3 — Authentication and authorization

- [ ] Create a `users` table with a password hash, role, and active flag — **PLANNED**
- [ ] Provide login (`POST /api/auth/login`) and a login page — **PLANNED (FR-001)**
- [ ] Provide logout that invalidates the session — **PLANNED (FR-004)**
- [ ] Manage sessions or tokens with idle and absolute expiry — **PLANNED (FR-005)**
- [ ] Hash passwords with Argon2id or bcrypt — **PLANNED (FR-003, NFR-001)**
- [ ] Require authentication on every staff endpoint and return `401` — **PLANNED (FR-006, FR-007)**
- [ ] Define `OWNER` and `EMPLOYEE` roles with a confirmed permission matrix — **PLANNED**
- [ ] Enforce permissions and return `403` — **PLANNED (FR-008)**
- [ ] Guard staff frontend routes and redirect to `/login` — **PLANNED**
- [ ] Rate-limit login attempts and record failures — **PLANNED**
- [ ] Record which user created or changed an order — **PLANNED (FR-015)**

> **Deployment blocker.** Every staff page and write endpoint is currently open. See [07-authentication-authorization.md](07-authentication-authorization.md).

## Phase 4 — Employee management

- [ ] Create an employee account (Owner/Admin) — **PLANNED (FR-010)**
- [ ] List and search employee accounts — **PLANNED (FR-011)**
- [ ] Edit an employee’s name, contact details, and role — **PLANNED (FR-012)**
- [ ] Deactivate and reactivate an account — **PLANNED (FR-013)**
- [ ] Block deactivated employees from logging in — **PLANNED (FR-014)**
- [ ] Keep historical orders attributed to deactivated employees — **PLANNED**

## Phase 5 — Customer management

- [x] Store a customer name and optional phone on each order — `orders.customer_name`, `orders.phone`
- [x] Support walk-in customers with no account — free-text fields
- [ ] Maintain a reusable `customers` record separate from orders — **PLANNED (FR-021)**
- [ ] Search customers by name or phone — **PLANNED (FR-022)**
- [ ] Update customer contact details — **PLANNED (FR-023)**
- [ ] Warn staff about a likely duplicate customer — **PLANNED (FR-025)**

## Phase 6 — Service and pricing management

- [x] Expose available services and per-kg prices — `GET /api/services`
- [x] Expose add-ons and flat prices
- [x] Bill a minimum of 3 kg per load
- [x] Add a 25% rush surcharge to the base price
- [x] Treat the server as the pricing authority; the client only displays quotes
- [ ] Store services and prices in the database — **PARTIAL: hardcoded in `utils/pricing.js` (FR-034)**
- [ ] Let the Owner/Admin create and edit services and prices without a deploy — **PLANNED (FR-034)**

## Phase 7 — Reports and analytics

- [x] Produce a daily sales report — `GET /api/reports/daily`
- [x] Produce a sales report for a custom date range — `GET /api/reports/range`
- [x] Report orders, kilos, sales, collected, receivable, and average ticket
- [x] Compare a period with the preceding equal-length period — `compare=1`
- [x] Break sales down by service
- [x] Break sales down by day, including days with no orders
- [x] List ready-but-unclaimed orders with days waiting — `GET /api/reports/unclaimed`
- [x] Export report data as CSV and print the report
- [x] Summarize today, yesterday, the week, and the status pipeline on the dashboard — `GET /api/orders/stats`
- [ ] Attribute collections by payment date — **PARTIAL: reports derive “collected” from the current `paid` flag, not payment timestamps**

## Phase 8 — Public website and tracking

- [x] Describe the shop and list services with prices — `pages/Landing.jsx`
- [x] Look up an order by claim number without logging in — `GET /api/track/:claimNo`
- [x] Return only safe fields (first name, service label, weight, total, paid, status, timestamps, history)
- [x] Reject malformed claim numbers with `400` and unknown claims with `404`
- [x] Show a four-step progress indicator with status messages — `pages/Tracking.jsx`
- [ ] Show an expected completion date — **PLANNED (FR-096)**
- [ ] Rate-limit the tracking endpoint — **PLANNED (FR-097)**
- [ ] Display the shop’s address, hours, and contact details — **PLANNED (FR-103)**

## Phase 9 — Testing and quality

- [x] ESLint runs on the frontend — **0 errors, 1 pre-existing `react-hooks/exhaustive-deps` warning in `hooks/useApi.js`**
- [x] Production build succeeds — `npm run build`
- [x] Manual API smoke checks for orders, status, payment, reports, and tracking
- [x] Manual responsive QA at 1440, 1024, and 390 px in light and dark schemes
- [x] Manual print QA for the claim stub (148 × 105 mm) and the A4 report
- [ ] Unit tests for pricing, change, status transitions, and dates — **PLANNED**
- [ ] API integration tests against a test database — **PLANNED**
- [ ] Component tests for forms, filters, and drawers — **PLANNED**
- [ ] End-to-end test of intake → ready → claimed → tracking — **PLANNED**
- [ ] CI pipeline running lint, build, and tests — **PLANNED**
- [ ] Accessibility audit and keyboard-only pass — **PARTIAL: semantic controls and some `aria-live`, no audit (NFR-006)**
- [ ] User acceptance testing signed off by the shop owner — **PLANNED**

> `npm test` is a placeholder (`echo "No tests specified"`). See [10-testing-documentation.md](10-testing-documentation.md).

## Phase 10 — Deployment and operations

- [x] Scripted local setup — `npm run install:all`, documented environment file
- [x] Database init and seed scripts — `npm run db:init`, `npm run db:seed`
- [x] Backend environment template without secrets — `backend/.env.example`
- [x] Production mode that serves the built SPA and hides error details — `NODE_ENV=production`
- [ ] HTTPS/TLS termination — **PLANNED**
- [ ] Process manager with restart-on-failure — **PLANNED**
- [ ] Automated database backups and a rehearsed restore — **PLANNED**
- [ ] Uptime monitoring on `/health` and error alerting — **PLANNED**
- [ ] Staging environment mirroring production — **PLANNED**
- [ ] End-to-end staging smoke test before release — **PLANNED**

> See [11-deployment-guide.md](11-deployment-guide.md). Do not expose the current build publicly.

## Phase 11 — Documentation

- [x] Root `README.md` describes the stack, setup, and limitations and links to `docs/`
- [x] Documentation index and status legend — `docs/README.md`
- [x] Overview, MVP scope, and numbered functional/non-functional requirements
- [x] Architecture, database design, and API documentation matching the code
- [x] Authentication plan, business processes, and UI/UX design
- [x] Testing plan, deployment guide, and future improvements
- [x] Status labels distinguish IMPLEMENTED, PARTIALLY IMPLEMENTED, and PLANNED throughout

---

## Next actions

1. **Next PR:** auto-refresh the dashboard after create/print, and download the claim stub as a PDF ([12-future-improvements.md](12-future-improvements.md) §12.1).
2. Implement authentication and role-based authorization before any deployment.
3. Add pricing and status-transition unit tests, then wire them into CI.
4. Replace the boolean payment flag with a `payments` table and receipts.
