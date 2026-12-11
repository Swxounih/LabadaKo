# 03 — Functional Requirements

Requirements use stable identifiers so code, tests, and the checklist can reference them. **Status** reflects the repository today: IMPLEMENTED, PARTIALLY IMPLEMENTED, or PLANNED.

**Last audited against the v2 migration:** 2026-12-11. Statuses below reflect the normalized 13-table schema (`database/schema_v2.sql`), session auth, and the known v2 regressions documented in [MVP-CHECKLIST.md](MVP-CHECKLIST.md). “Implemented” in schema/model layers alone (no route/UI) is recorded as PARTIALLY IMPLEMENTED.

## 3.1 Authentication and sessions

| ID | Requirement | Status |
|---|---|---|
| FR-001 | The system shall allow an authorized user to log in with a username/email and password. | IMPLEMENTED (username + password; email identifier not supported) |
| FR-002 | The system shall reject invalid credentials with a generic error that does not reveal which field was wrong. | IMPLEMENTED (`Invalid username or password`) |
| FR-003 | The system shall hash passwords with a modern adaptive algorithm; plaintext passwords shall never be stored. | IMPLEMENTED (bcryptjs, cost 12) |
| FR-004 | The system shall maintain an authenticated session or token and allow the user to log out. | IMPLEMENTED (express-session; logout destroys the session — clears the wrong cookie name, see 07 §7.1) |
| FR-005 | The system shall expire idle sessions and invalidate them on logout. | PARTIALLY IMPLEMENTED (8-hour cookie `maxAge`; logout invalidates; **no idle timeout**) |
| FR-006 | The system shall protect every staff page and staff API endpoint from unauthenticated access. | IMPLEMENTED (staff pages guarded; orders/reports APIs behind `requireAuth`; catalog/quote/track/health public by design) |
| FR-007 | The system shall return `401 Unauthorized` for missing or invalid credentials on protected endpoints. | IMPLEMENTED (live-verified) |
| FR-008 | The system shall return `403 Forbidden` when an authenticated user lacks permission for an action. | PARTIALLY IMPLEMENTED (`requireRole`/`requirePermission` exist but are applied to no route; no endpoint currently returns 403) |

## 3.2 Employee management (Owner/Admin)

| ID | Requirement | Status |
|---|---|---|
| FR-010 | The Owner/Admin shall be able to create an employee account. | PARTIALLY IMPLEMENTED (`User.createUser` model only; no endpoint/UI) |
| FR-011 | The Owner/Admin shall be able to view and search employee accounts. | PARTIALLY IMPLEMENTED (`User.listUsers` model only) |
| FR-012 | The Owner/Admin shall be able to edit an employee’s name, contact details, and role. | PARTIALLY IMPLEMENTED (`User.updateUser` model only) |
| FR-013 | The Owner/Admin shall be able to deactivate or reactivate an employee account. | PARTIALLY IMPLEMENTED (`active` flag via `updateUser`; no endpoint/UI to toggle it) |
| FR-014 | The system shall prevent deactivated employees from logging in. | IMPLEMENTED (login, `/auth/me`, and `requireAuth` reject inactive users) |
| FR-015 | The system shall record which user created or changed an order once authentication exists. | PARTIALLY IMPLEMENTED (`orders.user_id`, `order_status_history.changed_by`; detail drawer still hardcodes `changedBy = 1`) |

## 3.3 Customer management

| ID | Requirement | Status |
|---|---|---|
| FR-020 | The system shall record a customer name and optional phone number with each order. | IMPLEMENTED (linked customer or `walkin_*` snapshot fields on `orders`) |
| FR-021 | The system shall maintain a reusable customer record separate from individual orders. | PARTIALLY IMPLEMENTED (`customers` table + `Customer` model exist; no routes/UI; intake always sends walk-ins) |
| FR-022 | Staff shall be able to search customers by name or phone. | PARTIALLY IMPLEMENTED (`Customer.search` model only; order search matches linked customers) |
| FR-023 | Staff shall be able to update customer contact information. | PARTIALLY IMPLEMENTED (`Customer.updateCustomer` model only) |
| FR-024 | The system shall support walk-in customers without requiring an account. | IMPLEMENTED (`walkin_*` fields on order) |
| FR-025 | The system should warn staff when a new order appears to duplicate an existing customer. | PLANNED (no duplicate detection in the intake flow) |

## 3.4 Service and pricing management

| ID | Requirement | Status |
|---|---|---|
| FR-030 | The system shall expose the available laundry services and per-kilo prices. | IMPLEMENTED (DB-backed `GET /api/services`, includes `id`) |
| FR-031 | The system shall expose add-ons and their flat prices. | IMPLEMENTED (DB-backed; catalog also contains a percent-type add-on) |
| FR-032 | The system shall bill a minimum of 3 kg per load. | IMPLEMENTED (hardcoded `MIN_KG`; per-service DB `min_kg` is not consulted) |
| FR-033 | The system shall add a 25% surcharge to the base price for rush orders. | IMPLEMENTED (hardcoded `RUSH_SURCHARGE`) |
| FR-034 | The Owner/Admin shall be able to create, edit, activate, and deactivate services and prices. | PARTIALLY IMPLEMENTED (services/prices stored in DB and `Service` CRUD models exist; no admin endpoints/UI, and price *computation* still uses hardcoded constants — DB edits don't affect quotes) |
| FR-035 | The system shall reject prices that are negative or not numeric. | IMPLEMENTED (server-side calculation guards) |

## 3.5 Order management

| ID | Requirement | Status |
|---|---|---|
| FR-040 | Staff shall be able to create an order with customer name, phone, service, weight, add-ons, rush flag, payment flag, and notes. | PARTIALLY IMPLEMENTED (v2 payload wired end-to-end, but orders **with add-ons fail** with `400` in pricing; persistence needs live re-verification) |
| FR-041 | The system shall calculate base price, add-on total, rush fee, and grand total on the server. | PARTIALLY IMPLEMENTED (server-side, but hardcoded rates ignore DB prices and add-on objects are rejected) |
| FR-042 | The system shall generate a unique claim number in `LS-YYYYMMDD-NNNN` format. | IMPLEMENTED |
| FR-043 | The system shall display a printable claim stub containing claim number, customer, service, weight, add-ons, total, payment status, and received date. | IMPLEMENTED (v2-aware component; print QA stale, re-verify) |
| FR-044 | Staff shall be able to list orders with pagination. | IMPLEMENTED |
| FR-045 | Staff shall be able to search orders by claim number, customer name, or phone. | IMPLEMENTED |
| FR-046 | Staff shall be able to filter orders by status, service, payment status, and rush flag, and sort by newest, oldest, total, or waiting time. | PARTIALLY IMPLEMENTED (status/paid/rush/sort work; **service filter broken** — frontend sends `service=<code>`, backend reads `serviceId`) |
| FR-047 | Staff shall be able to view an order’s full details, price breakdown, and status history. | IMPLEMENTED |
| FR-048 | Staff shall be able to edit permitted order fields after creation. | PLANNED |
| FR-049 | Staff shall be able to cancel an order with a reason. | PLANNED (pending lifecycle decision) |
| FR-050 | The system shall show live status counts next to each status tab, scoped to the active search and secondary filters. | IMPLEMENTED |
| FR-051 | The system shall open the newly created order after intake so the stub can be reviewed or printed. | IMPLEMENTED (detail drawer opens; printing is manual) |
| FR-052 | The system shall refresh an open dashboard automatically after an order is created or printed. | PLANNED |

## 3.6 Order status and history

| ID | Requirement | Status |
|---|---|---|
| FR-060 | The system shall support the statuses `received`, `washing`, `ready`, and `claimed`. | IMPLEMENTED |
| FR-061 | The system shall allow only the next status in the sequence; skipping and going backward shall be rejected. | IMPLEMENTED |
| FR-062 | The system shall record a status-history entry for every change. | IMPLEMENTED (`order_status_history`, incl. `changed_by`) |
| FR-063 | The system shall set `ready_at` when an order becomes ready. | IMPLEMENTED |
| FR-064 | The system shall set `claimed_at` when an order is claimed. | IMPLEMENTED |
| FR-065 | The system shall mark an order paid when it is claimed. | IMPLEMENTED |
| FR-066 | The system shall display the current status and the timestamp of each completed step. | IMPLEMENTED |
| FR-067 | The system shall reject invalid status values with a `400` response. | IMPLEMENTED |
| FR-068 | The system shall support drying, folding, and cancellation statuses if the business approves them. | PLANNED |

## 3.7 Payments and POS

| ID | Requirement | Status |
|---|---|---|
| FR-070 | Staff shall be able to mark an order as fully paid at intake or later. | PARTIALLY IMPLEMENTED (boolean flag at intake; legacy `PATCH /:id/pay` later — tied to create-flow verification) |
| FR-071 | The system shall calculate the amount due from the order total. | IMPLEMENTED |
| FR-072 | The system shall record the amount actually paid. | PARTIALLY IMPLEMENTED (`payments` table + `recordPayment` logic exist, but the HTTP routes are not registered and no UI records amounts; only the boolean flag is written today) |
| FR-073 | The system shall support partial payments and show the remaining balance. | PARTIALLY IMPLEMENTED (summing/paid-flip logic in `Order.recordPayment`; unreachable — no routes, no UI, no balance display) |
| FR-074 | The system shall record a payment method (cash, e-wallet, bank transfer, card). | PARTIALLY IMPLEMENTED (`method` enum in schema/logic; unrouted) |
| FR-075 | The system shall generate a payment reference and maintain payment history. | PARTIALLY IMPLEMENTED (history query exists; reference is client-supplied, not generated; unrouted) |
| FR-076 | The system shall produce a transaction receipt for a payment. | PLANNED (claim stub is not a receipt) |
| FR-077 | The system shall reject payments that are negative or exceed the balance. | PARTIALLY IMPLEMENTED (positive-amount check in service/controller; overpayment beyond balance is not rejected) |
| FR-078 | The system shall report collected and receivable amounts for a period. | IMPLEMENTED (derived from the paid flag, not payment timestamps) |

## 3.8 Reports

| ID | Requirement | Status |
|---|---|---|
| FR-080 | The system shall produce a sales report for a selected date range. | IMPLEMENTED |
| FR-081 | The sales report shall include orders, kilos, sales, collected, receivable, and average ticket. | IMPLEMENTED |
| FR-082 | The system shall optionally compare a period with the immediately preceding equal-length period. | IMPLEMENTED |
| FR-083 | The system shall break sales down by service and by day. | IMPLEMENTED |
| FR-084 | The system shall list orders that are ready but not yet claimed, with days waiting. | IMPLEMENTED (endpoint; frontend unclaimed table still reads v1 fields and renders blank customer/service cells) |
| FR-085 | Staff shall be able to export report data as CSV and print a report. | IMPLEMENTED |

## 3.9 Public tracking

| ID | Requirement | Status |
|---|---|---|
| FR-090 | A customer shall be able to look up an order by claim number without logging in. | IMPLEMENTED |
| FR-091 | The public response shall include claim number, first name, service, weight, total, payment status, current status, and timestamps. | IMPLEMENTED |
| FR-092 | The public response shall not include phone number, full name, notes, or internal identifiers. | PARTIALLY IMPLEMENTED (order `id`/phone/notes omitted, but v2 history entries expose staff `changedBy {id, username}` — strip before public release) |
| FR-093 | The system shall reject malformed claim numbers with a `400` response. | IMPLEMENTED |
| FR-094 | The system shall return `404` for a valid-format claim number that does not exist. | IMPLEMENTED |
| FR-095 | The tracking page shall show a four-step progress indicator with status messages. | PARTIALLY IMPLEMENTED (component correct; page currently renders blank due to the shared `PublicLayout` children/`<Outlet />` mismatch) |
| FR-096 | The system should display an expected completion date when one is recorded. | PLANNED |
| FR-097 | The tracking endpoint shall be rate-limited to prevent enumeration. | PLANNED |

## 3.10 Public website

| ID | Requirement | Status |
|---|---|---|
| FR-100 | The public site shall describe the shop and its laundry services. | IMPLEMENTED |
| FR-101 | The public site shall display per-kilo prices and add-on prices. | PARTIALLY IMPLEMENTED (hardcoded in `Landing.jsx` and now diverged from DB prices — e.g. wash-dry-fold ₱60 on the page vs ₱90 in `services`) |
| FR-102 | The public site shall link to claim-number tracking. | IMPLEMENTED |
| FR-103 | The public site shall display shop address, hours, and contact details. | PLANNED (columns exist in `business_settings`; frontend does not display them) |
| FR-104 | The public site shall be usable on mobile, tablet, and desktop. | IMPLEMENTED |

## 3.11 System and operations

| ID | Requirement | Status |
|---|---|---|
| FR-110 | The API shall return consistent JSON errors with an `error` message. | IMPLEMENTED |
| FR-111 | The API shall validate route IDs, claim-number format, order filters, and report dates. | PARTIALLY IMPLEMENTED (`validateOrderFilters` still validates the v1 `service` code list; `serviceId`/`customerId`/`userId` are unvalidated) |
| FR-112 | The system shall initialize the database and seed sample data through scripts. | IMPLEMENTED (`db:init` → `schema_v2.sql`, `db:seed` → `seeds_v2.sql`, `migrate-v2.js` for existing v1 DBs) |
| FR-113 | The system shall provide a health endpoint. | IMPLEMENTED (`GET /health`; note the frontend `healthApi` helper incorrectly calls `/api/health`, which sits behind auth) |
| FR-114 | The system shall write structured application logs suitable for production monitoring. | PARTIALLY IMPLEMENTED (console errors only; `audit_logs` table/model exist but nothing writes to them) |
| FR-115 | The system shall prevent duplicate claim numbers under concurrent order creation. | PARTIALLY IMPLEMENTED (sequence is count-based; race is possible) |

## 3.12 Non-functional requirements

| ID | Category | Requirement | Status |
|---|---|---|---|
| NFR-001 | Security | Passwords shall be hashed and never logged. | IMPLEMENTED (bcryptjs; hashes stripped from API responses) |
| NFR-002 | Security | All staff APIs shall require authentication and authorization. | PARTIALLY IMPLEMENTED (authentication yes; authorization/403 enforcement not applied to any route) |
| NFR-003 | Security | Inputs shall be validated and SQL shall use parameterized statements. | IMPLEMENTED (parameterized queries; validation is partial — see FR-111) |
| NFR-004 | Security | Public tracking shall expose only safe fields and be rate-limited. | PARTIALLY IMPLEMENTED (field allow-list mostly; staff `changedBy` leaks via history; no rate limit) |
| NFR-005 | Usability | Core counter actions shall be reachable in one or two clicks. | IMPLEMENTED |
| NFR-006 | Usability | The interface shall be keyboard-accessible and announce dynamic results. | PARTIALLY IMPLEMENTED (semantic controls, some `aria-live`; no audit) |
| NFR-007 | Usability | The interface shall work from 390 px to desktop widths. | IMPLEMENTED (manually verified, v1-era — re-verify after layout fixes) |
| NFR-008 | Performance | Order listing shall paginate and indexed searches shall return quickly for one shop. | IMPLEMENTED (v2 indexes on status, date, customer/service/user FKs, walk-in name/phone) |
| NFR-009 | Reliability | Status changes shall be recorded atomically with their history. | PARTIALLY IMPLEMENTED (order creation is transactional; status advances still write order + history as separate statements) |
| NFR-010 | Maintainability | Business rules shall live in services/utilities, not controllers. | IMPLEMENTED |
| NFR-011 | Maintainability | Automated tests shall cover pricing, transitions, and API contracts. | PARTIALLY IMPLEMENTED (Playwright auth/intake e2e suite exists; no unit/API/component tests, no CI) |
| NFR-012 | Operability | Production deployment shall include backups and monitoring. | PLANNED |
| NFR-013 | Compatibility | The system shall run on Node.js 20+ and MySQL 8+. | IMPLEMENTED |
| NFR-014 | Localization | Dates and currency shall use Philippine English and Asia/Manila. | IMPLEMENTED (with a known claim-date timezone caveat) |

Cross-reference: [04-system-architecture.md](04-system-architecture.md), [06-api-documentation.md](06-api-documentation.md), [MVP-CHECKLIST.md](MVP-CHECKLIST.md).
