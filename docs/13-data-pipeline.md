# 13 — Data Pipeline

## 13.1 Purpose and scope

This document describes how data moves through LabadaKo: where it enters, how it is validated and transformed, which tables it lands in, and how it leaves the system as staff views, reports, public tracking, and live events. It reflects the repository as of **2026-12-21** and uses the same status labels as [docs/README.md](README.md):

| Label | Meaning |
|---|---|
| **IMPLEMENTED** | Present in the repository and working now. |
| **PARTIALLY IMPLEMENTED** | Some code exists, but a required part is missing. |
| **PLANNED** | Design or requirement only; no working code yet. |

**IMPLEMENTED:** order intake and quoting, doorstep weighing, status transitions, full-settlement payments (manual and Xendit QR), delivery-leg tracking, PSGC address lookup, dashboard/report reads, public tracking projection, and SSE fan-out.

**PARTIALLY IMPLEMENTED:** reporting collections (derived from the `paid` flag and order date, not payment dates); schema migration handling (idempotent boot checks instead of a migration framework).

**PLANNED:** receipts/refunds/voids, audit-log writes, collections-by-payment-date reporting, customer notifications, and any warehouse/export pipeline beyond CSV.

## 13.2 End-to-end pipeline

```mermaid
flowchart LR
  subgraph SRC["Sources and clients"]
    STAFF["Staff SPA<br/>Orders · Deliveries · Customers<br/>Services · Settings · Employees · Reports"]
    PUBLIC["Public pages<br/>Landing · Tracking · Payment result"]
    XENDIT["Xendit Payments API"]
    PSGC["PSGC address directory"]
    OPS["CLI scripts and boot checks<br/>init · seed · migrate · ensure schema"]
  end

  subgraph API["Express 5 API"]
    ROUTES["Routers<br/>public: catalog · track · auth · webhooks<br/>protected: orders · deliveries · customers<br/>services · reports · geo<br/>OWNER: employees · settings · zones"]
    MIDDLEWARE["Middleware<br/>JSON body checks · validation<br/>session auth · role guard · rate limits"]
    SERVICES["Services and pure rules<br/>pricing · order · delivery · xendit payment<br/>report · address / PSGC"]
    MODELS["Models and transactions<br/>parameterized SQL · mysql2 pool"]
    SSEHUB["SSE hub<br/>in-memory EventEmitter"]
  end

  subgraph DB["MySQL 8 — schema_v2 (17 tables)"]
    T_AUTH[("Auth<br/>roles · permissions<br/>role_permissions · users")]
    T_CUST[("Customers")]
    T_CAT[("Catalog<br/>services · addons")]
    T_ORDER[("Orders<br/>orders · order_addons<br/>order_status_history")]
    T_PAY[("Payments<br/>payments · payment_attempts")]
    T_DELIV[("Delivery<br/>delivery_zones · deliveries<br/>delivery_events")]
    T_SYS[("System<br/>business_settings · audit_logs")]
  end

  OUT["Read outputs<br/>dashboard stats · reports · CSV/print<br/>public tracking projection · shop info"]
  LIVE["Live consumers<br/>staff order drawer · public tracking"]

  STAFF -->|"JSON /api + session cookie"| ROUTES
  PUBLIC -->|"public JSON /api"| ROUTES
  XENDIT -->|"POST /api/webhooks/xendit<br/>x-callback-token verified"| ROUTES
  OPS --> DB
  ROUTES --> MIDDLEWARE --> SERVICES --> MODELS --> DB

  SERVICES <-->|"payment requests · cancel · query"| XENDIT
  SERVICES <-->|"address codes and names<br/>in-memory TTL cache"| PSGC
  MODELS --> OUT
  SERVICES -->|"publishOrder after committed writes"| SSEHUB --> LIVE
```

The API is the only writer to MySQL; the browser and public pages never hold database credentials. Xendit and PSGC are reached only from the server.

## 13.3 Sources and entry points

| Source | Entry points | Authentication | Notes |
|---|---|---|---|
| Staff SPA | `/api/orders/*`, `/api/deliveries/*`, `/api/customers/*`, `/api/services/*`, `/api/addons/*`, `/api/reports/*`, `/api/settings/*`, `/api/employees/*`, `/api/geo/*` | `labadako.sid` session cookie (`requireAuth`) | `/api/employees`, `/api/settings` (including delivery zones) also require `requireRole('OWNER')`. |
| Public pages | `GET /api/services`, `GET /api/public/info`, `POST /api/quote`, `POST /api/change`, `GET /api/track/:claimNo`, `GET /api/track/:claimNo/events` | None | Tracking lookup is rate-limited; the tracking SSE stream is not. Responses are whitelisted projections. |
| Auth | `POST /api/auth/login`, `POST /api/auth/logout`, `GET/PATCH /api/auth/me`, `POST /api/auth/change-password` | None for login; session for the rest | Login is rate-limited; passwords are bcrypt hashes. |
| Xendit | `POST /api/webhooks/xendit` | `x-callback-token` header matched against `XENDIT_WEBHOOK_TOKEN` | No session; unknown attempts are acknowledged `200` so other Xendit products do not retry-loop. |
| PSGC directory | Server-side `psgcService`, proxied to staff as `/api/geo/*` | Public directory; geo proxy is staff-authenticated | Responses cached in memory (24 h TTL) with in-flight de-duplication; nothing is persisted to MySQL. |
| CLI / boot | `init-db.js`, `seed-db.js`, `migrate-*.js`; boot-time `ensureXenditPaymentSchema`, `ensureDeliverySchema`, `ensureAddressSchema` | Local/service credentials | Seed data is development-only; boot checks are idempotent and non-fatal. |

## 13.4 Pipeline stages

| Stage | Location | What happens |
|---|---|---|
| 1. Collection | `backend/src/routes`, `controllers` | HTTP request, webhook payload, or external lookup is received; controllers read `req` and delegate. |
| 2. Validation and access | `middleware/auth.js`, `middleware/rateLimit.js`, `middleware/validate.js`, `middleware/errorHandler.js` | Session/auth and OWNER role checks, login/tracking rate limits, ID/filter/date validation, normalized `{ error }` responses. |
| 3. Business rules | `backend/src/services`, `backend/src/utils` | Pricing, full-settlement payment policy, status transitions, delivery-leg transitions, COD rules, public projections, reporting aggregates. Services never contain SQL or `req`/`res`. |
| 4. Persistence | `backend/src/models`, `config/database.js` | Parameterized SQL through a `mysql2/promise` pool (limit 10). Multi-row writes use transactions; `snake_case` rows are mapped to camelCase domain objects. |
| 5. Read models | Models + services | Joined reads compose orders with service, customer, add-ons, history, payments, and delivery legs; report aggregates are computed in `reportService`. |
| 6. Delivery | Controllers, `realtime/orderEvents.js`, frontend | JSON responses, client-side CSV/print, or SSE events published after committed writes. |

## 13.5 Flow 1 — Order intake

Quoting (`POST /api/quote`) is read-only: it resolves the active service and add-ons from `services`/`addons` and returns a `computePrice` breakdown without writing anything.

Creating an order (`POST /api/orders`) runs `orderService.create`:

1. Resolve customer: linked `customerId` or walk-in name fields (phone, if supplied, must be an 11-digit PH mobile).
2. Validate fulfillment in `deliveryService.prepareOrderLegs`: delivery enabled, address and street present, active zone whose barangay matches the address, valid non-past date and configured slot for each leg. Leg fees and zone names are snapshotted.
3. Decide price state: drop-off/delivery orders need a positive weight; pickup orders start with `weight_kg = NULL` and zero prices (`pricePending`) and cannot take an upfront payment yet.
4. Compute price from current catalog rows (`utils/pricing.js`) plus snapshotted delivery fees.
5. Generate the claim number `LS-YYYYMMDD-NNNN` (`COUNT(*)` of today's prefix + 1).
6. Persist one transaction (`Order.createOrder`):

| Table | Write |
|---|---|
| `orders` | Order row with fulfillment type, price snapshots (`base_price`, `addon_total`, `rush_fee`, `delivery_fee`, `total`), `status = 'received'`, optional `weight_kg`. |
| `order_addons` | One row per add-on with `price_at_time` snapshot. |
| `order_status_history` | Initial `received` row with `changed_by`. |
| `deliveries` | One row per pickup/return leg (`scheduled`, address, zone and fee snapshots, date, slot). |
| `delivery_events` | Initial `scheduled` event per leg. |
| `payments` | Optional upfront payment row: applied amount = order total, tendered and server-computed change due. Sets `orders.paid = 1` when covered. |

```mermaid
sequenceDiagram
  participant U as Staff UI
  participant API as Express API
  participant DB as MySQL
  participant X as Xendit

  U->>API: POST /api/quote
  API->>DB: read active service and add-ons
  API-->>U: price breakdown

  U->>API: POST /api/orders
  API->>API: validate customer, fulfillment legs, weight, upfront payment
  API->>DB: BEGIN orders + order_addons + order_status_history + deliveries + delivery_events + optional payments COMMIT
  API-->>U: 201 order + claim number
  Note over API: publishOrder sends the staff-shaped order to SSE subscribers

  alt Manual settlement at intake or counter
    U->>API: POST /api/orders/:id/payments full remaining balance
    API->>DB: BEGIN INSERT payments + set paid flag COMMIT
    API-->>U: payment + updated order via SSE
  else Xendit QR payment
    U->>API: POST /api/orders/:id/payment-requests
    API->>DB: INSERT payment_attempts pending with server-derived amount
    API->>X: create payment request
    API-->>U: QR payload or redirect URL
    X-->>API: webhook payment.capture or reconciliation poll
    API->>DB: BEGIN lock attempt and order, check amount, INSERT payments, update attempt, set paid COMMIT
    API-->>U: updated order via SSE
  end
```

## 13.6 Flow 2 — Weigh-in, status, and delivery legs

**Doorstep weighing (price-pending pickup orders).** Triggered by `POST /api/orders/:id/weigh` or by completing a pickup leg (`PATCH /api/deliveries/:id/deliver` with `weightKg`). `deliveryService.weighOrder` reads the service and saved add-on snapshots, recomputes base/add-ons/rush from current catalog rates plus the snapshotted delivery fee, and updates `orders` (`weight_kg`, `base_price`, `addon_total`, `rush_fee`, `total`, `weighed_at`, `weighed_by`) only while `weight_kg IS NULL`, so it can run once. A pickup order cannot move to `washing` while its weight is null.

**Status advance (`PATCH /api/orders/:id/status`).** `orderService.advanceStatus` allows only the next state in `received → washing → ready → claimed`. Claiming is blocked when recorded payments do not cover `orders.total` (legacy `paid` flags are grandfathered) or when an open return delivery exists. The service updates `orders` (setting `ready_at`/`claimed_at` and appending `order_status_history`) and then publishes the order. The order update and history insert are currently separate statements, not one transaction (known caveat).

**Delivery legs (`PATCH /api/deliveries/:id/{assign,unassign,dispatch,deliver,fail,cancel}`).** `deliveryService` validates each transition (`scheduled → assigned → out_for_delivery → delivered`; `failed` from `out_for_delivery`; re-assign from `failed`; cancellation from `scheduled`/`assigned`/`failed`), updates `deliveries` status/timestamps, appends a `delivery_events` row with actor and note, and publishes the updated order. Return-leg completion requires full payment or records the remaining balance as a COD `payments` row in the same action, then moves the order to `claimed`. A failed leg stores `failure_reason`; public tracking never exposes the failure note.

## 13.7 Flow 3 — Payment settlement

Business policy is full settlement: every payment must cover the remaining balance; underpayments and overpayments are rejected with `400` and the transaction rolls back.

**Manual payment (`POST /api/orders/:id/payments`).** `orderService.recordPayment` rejects pending-price orders, requires a valid method and a reference for non-cash methods, checks the amount equals the remaining balance, and calls `Order.recordPayment`. Inside one transaction the model inserts the `payments` row (`amount`, `tendered_amount`, `change_due`, method, reference, `received_by`, notes), checks `SUM(amount)` against `orders.total`, and flips `orders.paid = 1` when covered. The service then publishes the order.

**Xendit QR payment (GCash, Maya, QRPh).** Attempts are stored separately from payments:

| Step | Endpoint | Data effect |
|---|---|---|
| Create attempt | `POST /api/orders/:id/payment-requests` | Reuses an unexpired pending attempt with a QR payload, or inserts `payment_attempts` (`pending`, server-derived remaining amount, 15-minute expiry) and calls Xendit. A pending attempt is **not** a payment. |
| Poll status | `GET /api/orders/:id/payment-requests/latest` and `/:attemptId`, or `POST .../refresh` | Reconciles against Xendit; succeeded attempts are settled; failed/expired/cancelled attempts are marked terminal; amount mismatch is logged and not settled. |
| Cancel | `POST .../:attemptId/cancel` | Cancels the remote request when possible and marks the attempt `cancelled`. |
| Simulate (test mode only) | `POST .../:attemptId/simulate` | QRPh only; asks Xendit's test simulator to approve, then reconciles. Disabled for live keys. |
| Webhook | `POST /api/webhooks/xendit` | Token-verified `payment.capture`/failure events map to the attempt and settle or terminate it. |

Both the webhook and the reconciliation poll funnel into `PaymentAttempt.settleAttempt`, an idempotent transaction: it locks the attempt `FOR UPDATE`, returns early if already succeeded/terminal, checks that `SUM(payments) + amount` does not exceed the order total, inserts the `payments` row (`method = 'ewallet'`, channel, provider reference, `received_by = initiated_by`), updates the attempt to `succeeded` with `payment_id` and `settled_at`, and sets `orders.paid = 1` when fully covered. After commit, the order is republished to SSE subscribers; a failed SSE publish is logged but does not fail the webhook. Amount or currency mismatches are logged and not settled.

## 13.8 Flow 4 — Reads, reports, and live outputs

| Output | Entry point | Implementation | Notes |
|---|---|---|---|
| Dashboard stats | `GET /api/orders/stats` | `Order.getStatistics` | Counts, daily totals, attention items. |
| Order list/detail | `GET /api/orders`, `GET /api/orders/:id` | `Order` joins + `services/orderDetails.js` | Attaches service, customer, add-ons, status history, payments, and delivery legs with events. |
| Sales and unclaimed reports | `GET /api/reports/daily`, `/range`, `/unclaimed` | `reportService` over `Order.find*` reads | Counts orders by `created_at` in the shop timezone; excludes price-pending orders (`weight_kg IS NULL`) from sales/average; includes delivery fees; “collected” comes from `orders.paid`, not payment timestamps. CSV/print happen client-side. |
| Public tracking snapshot | `GET /api/track/:claimNo` | `trackController.toPublicStatus` | Rate-limited whitelist: first name only, service, weight, price breakdown, paid flag, status, timestamps, history statuses/times, delivery legs with rider name/phone while open, leg statuses/times, public-safe event statuses. Excludes phone, notes, address, internal IDs. |
| Public tracking live stream | `GET /api/track/:claimNo/events` | `streamOrderEvents` with `toPublicStatus` mapping | Sends initial snapshot, then updates; 25 s heartbeat. Not rate-limited. |
| Staff live stream | `GET /api/orders/:id/events` | `streamOrderEvents` | Staff-shaped order payload; initial snapshot plus updates. |
| Public landing data | `GET /api/services`, `GET /api/public/info` | `catalogController` | Live catalog, shop info, hours, delivery zones/slots. |
| Staff SSE publication | After successful mutations | `publishOrder` in `realtime/orderEvents.js` | Called after status advances, payment recording, delivery mutations, weigh-in, and Xendit settlement. In-memory EventEmitter, single process. |

## 13.9 Storage map (17 tables)

| Group | Tables | Written by | Read by |
|---|---|---|---|
| Auth | `roles`, `permissions`, `role_permissions`, `users` | Seeding; employee management (OWNER); profile self-service | Login/session auth, role checks, staff/rider lists, attribution joins |
| Customers | `customers` | Customer management, intake linking (with PSGC-composed address) | Customers page, intake search, order joins |
| Catalog | `services`, `addons` | Services & Add-ons management (OWNER-gated seeding) | Pricing quotes, order creation, public landing, management lists |
| Orders | `orders`, `order_addons`, `order_status_history` | Order creation transaction, weighing, status advance | Orders, dashboard, reports, tracking, order joins |
| Payments | `payments`, `payment_attempts` | Upfront payment in order transaction, manual payment transaction, Xendit settlement transaction | Order detail/payment history, pay gate, reporting flag |
| Delivery | `delivery_zones`, `deliveries`, `delivery_events` | Settings zone admin, order creation transaction, delivery transitions | Deliveries page, order drawer, public tracking, intake config |
| System | `business_settings`, `audit_logs` | Settings update; `audit_logs` has no writers | Public info, delivery config; `audit_logs` has no readers in the app |

## 13.10 Integrity and quality rules

- **Parameterized SQL only.** Every statement uses `?` placeholders; models map rows to domain objects.
- **Money is `DECIMAL`.** Amounts are rounded to two decimals; tendered amount and `change_due` are computed server-side, never trusted from the client.
- **Price and fee snapshots.** `orders` price columns, `order_addons.price_at_time`, and `deliveries.fee`/`zone_name` freeze values at the time of the sale so later catalog or zone edits do not rewrite history.
- **Server-derived payment amounts.** Xendit attempt amounts come from the order's remaining balance; the client never supplies them.
- **Transactions.** Order creation (order + add-ons + history + legs + upfront payment), manual payment, and Xendit settlement are transactional; settlement is idempotent via row locks and terminal-state checks.
- **Payment policy.** No partial payments; payments cannot exceed the remaining balance; claiming requires full coverage.
- **Public projection.** Tracking responses are built by whitelist functions (`toPublicStatus`, `toPublicDelivery`), never by serializing raw rows.
- **Rate limits.** Login attempts and tracking lookups are limited; the tracking SSE stream and other public endpoints are not.
- **Schema management.** Fresh databases use `database/schema_v2.sql`; existing databases get idempotent scripts and boot-time `ensure*Schema()` checks instead of a migration framework.

## 13.11 Known gaps and planned work

| Gap | Status | Detail |
|---|---|---|
| Collections by payment date | PLANNED | Reports use `orders.paid` and order creation date; payment timestamps exist but are not aggregated. |
| Audit log writes | PLANNED | `audit_logs` and the `AuditLog` model exist; no mutation writes to them. Attribution relies on `changed_by` columns and status/delivery history. |
| Receipts, refunds, voids | PLANNED | No correction path for a mis-recorded payment; the claim stub is not a receipt. |
| Claim-number race and date prefix | Known caveat | Count-plus-one can collide under concurrency (unique index returns `409`); date prefix uses UTC while shop reports use the shop timezone. |
| Status advance atomicity | Known caveat | `orders` update and `order_status_history` insert are separate statements. |
| Multi-instance readiness | PLANNED | Sessions and the SSE hub are in-memory and single-process; a shared store/adapter is needed to scale out. |
| Analytics/export pipeline | PLANNED | No warehouse, ETL, or scheduled export; only per-report CSV and print. |
| External dependency failures | Handled partially | PSGC lookups fail open for address formatting and cache in memory; Xendit webhooks return `503` when the token is unconfigured and rely on retries for DB errors. |
| Customer notifications | PLANNED | No SMS/email pipeline; staff contact customers manually. |

## 13.12 Maintenance rules

1. When an endpoint changes what it writes or reads, update this document and the corresponding section of [04-system-architecture.md](04-system-architecture.md), [05-database-design.md](05-database-design.md), [06-api-documentation.md](06-api-documentation.md), or [08-business-processes.md](08-business-processes.md) in the same change.
2. Keep the overview diagram in [docs/README.md](README.md) aligned with §13.2 here.
3. Use **IMPLEMENTED** / **PARTIALLY IMPLEMENTED** / **PLANNED** based on code in the repository, not intent.
4. Never include secrets or real credentials in examples.
