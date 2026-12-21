# 03 — Functional Requirements

Requirements use stable identifiers so code, tests, and the checklist can reference them. **Status** reflects the repository today: IMPLEMENTED, PARTIALLY IMPLEMENTED, or PLANNED.

**Last audited against the v2 migration + management modules + fix waves:** 2026-12-11. Statuses below reflect the normalized v2 schema (`database/schema_v2.sql`, now 17 tables), session auth with OWNER-route enforcement, DB-driven pricing, and routed payments. “Implemented” in schema/model layers alone (no route/UI) is recorded as PARTIALLY IMPLEMENTED.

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
| FR-008 | The system shall return `403 Forbidden` when an authenticated user lacks permission for an action. | IMPLEMENTED for OWNER-only routes (`/api/employees`, `/api/settings` return 403 to EMPLOYEE sessions, live-verified); reports role decision still pending |

## 3.2 Employee management (Owner/Admin)

| ID | Requirement | Status |
|---|---|---|
| FR-010 | The Owner/Admin shall be able to create an employee account. | IMPLEMENTED (endpoint + page; backend OWNER-enforced) |
| FR-011 | The Owner/Admin shall be able to view and search employee accounts. | IMPLEMENTED |
| FR-012 | The Owner/Admin shall be able to edit an employee’s name, contact details, and role. | PARTIALLY IMPLEMENTED (name/role/active editable; every user can also self-edit name and change own password from Profile, and owners can reset staff passwords — but users have no email/phone contact-detail fields) |
| FR-013 | The Owner/Admin shall be able to deactivate or reactivate an employee account. | IMPLEMENTED (`active` toggle in edit form) |
| FR-014 | The system shall prevent deactivated employees from logging in. | IMPLEMENTED (login, `/auth/me`, and `requireAuth` reject inactive users) |
| FR-015 | The system shall record which user created or changed an order once authentication exists. | IMPLEMENTED (`orders.user_id`, `order_status_history.changed_by` from the signed-in user; hardcoded fallback removed) |

## 3.3 Customer management

| ID | Requirement | Status |
|---|---|---|
| FR-020 | The system shall record a customer name and optional phone number with each order. | IMPLEMENTED (linked customer or `walkin_*` snapshot fields on `orders`) |
| FR-021 | The system shall maintain a reusable customer record separate from individual orders. | IMPLEMENTED (CRUD endpoints/page; intake links via `customer_id`) |
| FR-022 | Staff shall be able to search customers by name or phone. | IMPLEMENTED (page search, intake search, find-by-phone) |
| FR-023 | Staff shall be able to update customer contact information. | IMPLEMENTED |
| FR-024 | The system shall support walk-in customers without requiring an account. | IMPLEMENTED (`walkin_*` fields on order) |
| FR-025 | The system should warn staff when a new order appears to duplicate an existing customer. | IMPLEMENTED (phone-based: intake warns on an existing phone number with a one-click link action; name-similarity matching not implemented) |

## 3.4 Service and pricing management

| ID | Requirement | Status |
|---|---|---|
| FR-030 | The system shall expose the available laundry services and per-kilo prices. | IMPLEMENTED (DB-backed `GET /api/services`, includes `id`) |
| FR-031 | The system shall expose add-ons and their flat prices. | IMPLEMENTED (DB-backed; catalog also contains a percent-type add-on) |
| FR-032 | The system shall bill a minimum of 3 kg per load. | IMPLEMENTED (per-service DB `min_kg`, default 3) |
| FR-033 | The system shall add a 25% surcharge to the base price for rush orders. | IMPLEMENTED |
| FR-034 | The Owner/Admin shall be able to create, edit, activate, and deactivate services and prices. | IMPLEMENTED (admin endpoints + Services page; managing services is intentionally available to all authenticated staff, not OWNER-restricted; computation is DB-driven) |
| FR-035 | The system shall reject prices that are negative or not numeric. | IMPLEMENTED (server-side calculation guards) |

## 3.5 Order management

| ID | Requirement | Status |
|---|---|---|
| FR-040 | Staff shall be able to create an order with customer name, phone, service, weight, add-ons, rush flag, payment flag, and notes. | IMPLEMENTED (live-verified create with add-ons → 201) |
| FR-041 | The system shall calculate base price, add-on total, rush fee, and grand total on the server. | IMPLEMENTED (DB-driven catalog prices, incl. percent add-ons) |
| FR-042 | The system shall generate a unique claim number in `LS-YYYYMMDD-NNNN` format. | IMPLEMENTED |
| FR-043 | The system shall display a printable claim stub containing claim number, customer, service, weight, add-ons, total, payment status, and received date. | IMPLEMENTED (v2-aware component; print QA stale, re-verify) |
| FR-044 | Staff shall be able to list orders with pagination. | IMPLEMENTED |
| FR-045 | Staff shall be able to search orders by claim number, customer name, or phone. | IMPLEMENTED |
| FR-046 | Staff shall be able to filter orders by status, service, payment status, and rush flag, and sort by newest, oldest, total, or waiting time. | IMPLEMENTED (service via validated `serviceId`, live-verified) |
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
| FR-065 | The system shall mark an order paid when it is claimed. | IMPLEMENTED (superseded by pay-before-release: claiming is blocked until the order is fully paid via recorded payments; claiming itself no longer sets the flag) |
| FR-066 | The system shall display the current status and the timestamp of each completed step. | IMPLEMENTED |
| FR-067 | The system shall reject invalid status values with a `400` response. | IMPLEMENTED |
| FR-068 | The system shall support drying, folding, and cancellation statuses if the business approves them. | PLANNED |

## 3.7 Payments and POS

| ID | Requirement | Status |
|---|---|---|
| FR-070 | Staff shall be able to mark an order as fully paid at intake or later. | IMPLEMENTED (flag at intake; full remaining-balance payment later via drawer) |
| FR-071 | The system shall calculate the amount due from the order total. | IMPLEMENTED (drawer defaults to remaining balance) |
| FR-072 | The system shall record the amount actually paid. | IMPLEMENTED (registered endpoint + drawer form; live-verified) |
| FR-073 | The system shall support partial payments and show the remaining balance. | PLANNED (removed by business decision 2026-12-11: no partial payments — every recording must settle the remaining balance in full; remaining balance is still displayed, and historical partial rows remain readable) |
| FR-074 | The system shall record a payment method (cash, e-wallet, bank transfer, card). | IMPLEMENTED (method enum + UI select) |
| FR-075 | The system shall generate a payment reference and maintain payment history. | PARTIALLY IMPLEMENTED (history maintained and rendered; reference is staff-entered, not system-generated) |
| FR-076 | The system shall produce a transaction receipt for a payment. | PLANNED (claim stub is not a receipt) |
| FR-077 | The system shall reject payments that are negative or exceed the balance. | IMPLEMENTED (positive check + overpayment `400` with rollback, live-verified) |
| FR-078 | The system shall report collected and receivable amounts for a period. | IMPLEMENTED (derived from the paid flag, not payment timestamps) |

## 3.8 Reports

| ID | Requirement | Status |
|---|---|---|
| FR-080 | The system shall produce a sales report for a selected date range. | IMPLEMENTED |
| FR-081 | The sales report shall include orders, kilos, sales, collected, receivable, delivery fees, pending weigh-in count, and average ticket. | IMPLEMENTED (unweighed pickup orders are excluded from sales totals and average ticket but counted as `pendingCount`) |
| FR-082 | The system shall optionally compare a period with the immediately preceding equal-length period. | IMPLEMENTED |
| FR-083 | The system shall break sales down by service and by day. | IMPLEMENTED |
| FR-084 | The system shall list orders that are ready but not yet claimed, with days waiting. | IMPLEMENTED (endpoint + frontend table/CSV read nested v2 fields) |
| FR-085 | Staff shall be able to export report data as CSV and print a report. | IMPLEMENTED |

## 3.9 Public tracking

| ID | Requirement | Status |
|---|---|---|
| FR-090 | A customer shall be able to look up an order by claim number without logging in. | IMPLEMENTED |
| FR-091 | The public response shall include claim number, first name, service, weight, total, payment status, current status, timestamps, fulfillment type, delivery fee, pending-price flag, and safe delivery progress fields. | IMPLEMENTED (leg kind/status/scheduledDate/slotLabel/zoneName/zoneEta/fee/riderName/riderPhone/timestamps/event statuses only) |
| FR-092 | The public response shall not include phone number, full name, notes, address, or internal identifiers (customer phone, staff ids/usernames, delivery address, failure reasons are excluded). | IMPLEMENTED (history stripped to `{status, changedAt}`; delivery projection whitelisted and unit-tested) |
| FR-093 | The system shall reject malformed claim numbers with a `400` response. | IMPLEMENTED |
| FR-094 | The system shall return `404` for a valid-format claim number that does not exist. | IMPLEMENTED |
| FR-095 | The tracking page shall show a four-step progress indicator with status messages. | IMPLEMENTED (blank-page layout bug fixed by removing the duplicate layout wrapper) |
| FR-096 | The system should display an expected completion date when one is recorded. | PLANNED |
| FR-097 | The tracking endpoint shall be rate-limited to prevent enumeration. | PLANNED |

## 3.10 Public website

| ID | Requirement | Status |
|---|---|---|
| FR-100 | The public site shall describe the shop and its laundry services. | IMPLEMENTED |
| FR-101 | The public site shall display per-kilo prices and add-on prices. | IMPLEMENTED (Landing loads `/api/services` catalog; starting price/minimum/rush computed from live data) |
| FR-102 | The public site shall link to claim-number tracking. | IMPLEMENTED |
| FR-103 | The public site shall display shop address, hours, and contact details. | IMPLEMENTED (served by public `GET /api/public/info`; shown in hero/footer and delivery coverage section when enabled) |
| FR-104 | The public site shall be usable on mobile, tablet, and desktop. | IMPLEMENTED |

## 3.11 System and operations

| ID | Requirement | Status |
|---|---|---|
| FR-110 | The API shall return consistent JSON errors with an `error` message. | IMPLEMENTED |
| FR-111 | The API shall validate route IDs, claim-number format, order filters, and report dates. | IMPLEMENTED (`serviceId` validated as positive integer; legacy `service` code list retained for back-compat) |
| FR-112 | The system shall initialize the database and seed sample data through scripts. | IMPLEMENTED (`db:init` → `schema_v2.sql`, `db:seed` → `seeds_v2.sql`, `migrate-v2.js` for existing v1 DBs) |
| FR-113 | The system shall provide a health endpoint. | IMPLEMENTED (`GET /health`; note the frontend `healthApi` helper incorrectly calls `/api/health`, which sits behind auth) |
| FR-114 | The system shall write structured application logs suitable for production monitoring. | PARTIALLY IMPLEMENTED (console errors only; `audit_logs` table/model exist but nothing writes to them) |
| FR-115 | The system shall prevent duplicate claim numbers under concurrent order creation. | PARTIALLY IMPLEMENTED (sequence is count-based; race is possible) |

## 3.12 Non-functional requirements

| ID | Category | Requirement | Status |
|---|---|---|---|
| NFR-001 | Security | Passwords shall be hashed and never logged. | IMPLEMENTED (bcryptjs; hashes stripped from API responses) |
| NFR-002 | Security | All staff APIs shall require authentication and authorization. | PARTIALLY IMPLEMENTED (authentication everywhere; authorization enforced on OWNER-only routes — reports decision pending) |
| NFR-003 | Security | Inputs shall be validated and SQL shall use parameterized statements. | IMPLEMENTED (parameterized queries; validation is partial — see FR-111) |
| NFR-004 | Security | Public tracking shall expose only safe fields and be rate-limited. | IMPLEMENTED (strict allow-list incl. delivery projection; lookup rate-limited on `GET /api/track/:claimNo`; SSE stream itself is not rate-limited) |
| NFR-005 | Usability | Core counter actions shall be reachable in one or two clicks. | IMPLEMENTED |
| NFR-006 | Usability | The interface shall be keyboard-accessible and announce dynamic results. | PARTIALLY IMPLEMENTED (semantic controls, some `aria-live`; no audit) |
| NFR-007 | Usability | The interface shall work from 390 px to desktop widths. | IMPLEMENTED (manually verified, v1-era — re-verify after layout fixes) |
| NFR-008 | Performance | Order listing shall paginate and indexed searches shall return quickly for one shop. | IMPLEMENTED (v2 indexes on status, date, customer/service/user FKs, walk-in name/phone) |
| NFR-009 | Reliability | Status changes shall be recorded atomically with their history. | PARTIALLY IMPLEMENTED (order creation is transactional; status advances still write order + history as separate statements) |
| NFR-010 | Maintainability | Business rules shall live in services/utilities, not controllers. | IMPLEMENTED |
| NFR-011 | Maintainability | Automated tests shall cover pricing, transitions, and API contracts. | PARTIALLY IMPLEMENTED (unit tests for pricing, filters, Xendit, delivery rules + public tracking whitelist — 43 passing; Playwright auth e2e exists; delivery e2e/API/component tests and CI still missing) |
| NFR-012 | Operability | Production deployment shall include backups and monitoring. | PLANNED |
| NFR-013 | Compatibility | The system shall run on Node.js 20+ and MySQL 8+. | IMPLEMENTED |
| NFR-014 | Localization | Dates and currency shall use Philippine English and Asia/Manila. | IMPLEMENTED (with a known claim-date timezone caveat) |

## 3.13 Pickup & delivery

| ID | Requirement | Status |
|---|---|---|
| FR-120 | Staff shall select a fulfillment type per order: drop-off, pickup, delivery, or pickup + delivery. | IMPLEMENTED (existing `received → washing → ready → claimed` workflow unchanged) |
| FR-121 | Each delivery leg (pickup, return) shall record an address, one zone, a date, a preset time slot from settings, and a flat zone fee snapshotted per leg. | IMPLEMENTED (`prepareOrderLegs`; zones configurable by OWNER in Settings) |
| FR-122 | Delivery coverage, municipality, time slots, and instructions shall be configurable in Settings. | IMPLEMENTED (`/api/settings` delivery fields; `/api/settings/delivery-zones/*` OWNER-gated CRUD) |
| FR-123 | The public shop info endpoint shall expose active zones, slots, and delivery availability. | IMPLEMENTED (`GET /api/public/info`) |
| FR-124 | Delivery legs shall follow their own lifecycle: `scheduled → assigned → out_for_delivery → delivered` (with `failed`/`cancelled` branches). | IMPLEMENTED (pure state machine in `utils/delivery.js`, staff endpoints under `/api/deliveries`) |
| FR-125 | Riders shall be existing active staff accounts; the rider's name (and optional phone) shall be visible to customers on tracking. | IMPLEMENTED (`users.phone`; `GET /api/deliveries/riders`) |
| FR-126 | Pickup orders shall be created without weight/price (claim number issued immediately); the actual weight is recorded by the rider at pickup and the price computed from the DB catalog. | IMPLEMENTED (`POST /api/orders/:id/weigh` or `weightKg` on pickup deliver; order stays price-pending until weighed) |
| FR-127 | An order with unweighed pickup shall not advance `received → washing`, and upfront payment shall be rejected until weighed. | IMPLEMENTED (pending orders excluded from sales totals/average ticket, counted as pending) |
| FR-128 | Return-leg delivery shall require full payment; COD collection may be recorded atomically with marking the leg delivered, which completes the order (`claimed`). | IMPLEMENTED (reuses pay-before-release; manual `claimed` blocked while an open return leg exists) |
| FR-129 | Customers shall see delivery progress, ETA window, rider name, and pending-weight/pay-on-delivery states on tracking. | IMPLEMENTED (SSE pushes delivery changes via `publishOrder`) |

Cross-reference: [04-system-architecture.md](04-system-architecture.md), [06-api-documentation.md](06-api-documentation.md), [MVP-CHECKLIST.md](MVP-CHECKLIST.md).
