# 05 — Database Design

## 5.1 Overview

**Implemented database:** one MySQL 8 schema named `labadako`, created by `database/schema_v2.sql` (`npm run db:init`). It contains **17 tables**:

| Group | Tables |
|---|---|
| Auth & authorization | `roles`, `permissions`, `role_permissions`, `users` |
| Customers | `customers` |
| Catalog | `services`, `addons` |
| Orders | `orders`, `order_addons`, `order_status_history` |
| Payments | `payments`, `payment_attempts` |
| Delivery | `delivery_zones`, `deliveries`, `delivery_events` |
| System | `business_settings` (singleton), `audit_logs` |

**What is actually used today** (important — schema landing ≠ wired up):

- **Fully used:** `roles`/`users` (login, session auth), `services`/`addons` (catalog + DB-driven pricing), `orders`, `order_addons`, `order_status_history`, `payments` (manual full-settlement and settled Xendit attempts), `payment_attempts` (Xendit QR flows), `customers` (CRUD endpoints/page + intake linking), `business_settings` and `delivery_zones` (settings endpoints/page), `deliveries` and `delivery_events` (pickup & delivery legs + history).
- **Created but still unused:** `audit_logs` + `AuditLog` model — no code writes audit logs yet; attribution rides on `changed_by`/history columns. Orders still also carry the boolean `paid` flag (kept in sync when payments reach the total; legacy `PATCH /orders/:id/pay` writes no payment row, and reports still derive “collected” from the flag — see §5.9).

The v1 two-table schema (`database/schema.sql`: `orders` + `status_history`) is superseded. Existing v1 databases migrate with `backend/scripts/migrate-v2.js` after applying `schema_v2.sql` (run `npm run db:init` against the target DB first so the v2 tables exist).

## 5.2 Actual ERD (v2)

```mermaid
erDiagram
  ROLES ||--o{ USERS : "has"
  ROLES ||--o{ ROLE_PERMISSIONS : "grants"
  PERMISSIONS ||--o{ ROLE_PERMISSIONS : "granted via"
  USERS ||--o{ ORDERS : "creates"
  CUSTOMERS ||--o{ ORDERS : "places (walk-in = NULL)"
  SERVICES ||--o{ ORDERS : "selected for"
  ORDERS ||--o{ ORDER_ADDONS : "includes"
  ADDONS ||--o{ ORDER_ADDONS : "added via"
  ORDERS ||--o{ ORDER_STATUS_HISTORY : "records"
  ORDERS ||--o{ PAYMENTS : "settled by"
  USERS ||--o{ PAYMENTS : "receives"
  ORDERS ||--o{ PAYMENT_ATTEMPTS : "attempted via"
  USERS ||--o{ PAYMENT_ATTEMPTS : "initiates"
  PAYMENTS ||--o| PAYMENT_ATTEMPTS : "settles"
  ORDERS ||--o{ DELIVERIES : "fulfilled by"
  DELIVERY_ZONES ||--o{ DELIVERIES : "priced by"
  USERS ||--o{ DELIVERIES : "rider / created by"
  DELIVERIES ||--o{ DELIVERY_EVENTS : "logs"
  USERS ||--o{ DELIVERY_EVENTS : "changes"
  USERS ||--o{ ORDER_STATUS_HISTORY : "changed by"
  USERS ||--o{ AUDIT_LOGS : "acts"

  ORDERS {
    INT id PK
    VARCHAR claim_no UK
    INT customer_id FK
    VARCHAR walkin_given_name
    VARCHAR walkin_middle_name
    VARCHAR walkin_surname
    VARCHAR walkin_phone
    TINYINT service_id FK
    INT user_id FK
    ENUM fulfillment_type
    DECIMAL weight_kg
    TINYINT rush
    DECIMAL base_price
    DECIMAL addon_total
    DECIMAL rush_fee
    DECIMAL delivery_fee
    DECIMAL total
    TINYINT paid
    ENUM status
    TEXT notes
    DATETIME weighed_at
    INT weighed_by FK
    DATETIME created_at
    DATETIME ready_at
    DATETIME claimed_at
  }

  ORDER_STATUS_HISTORY {
    INT id PK
    INT order_id FK
    ENUM status
    INT changed_by FK
    DATETIME changed_at
  }

  PAYMENTS {
    INT id PK
    INT order_id FK
    DECIMAL amount
    DECIMAL tendered_amount
    DECIMAL change_due
    ENUM method
    VARCHAR channel
    VARCHAR reference
    INT received_by FK
    TEXT notes
    DATETIME created_at
  }

  PAYMENT_ATTEMPTS {
    INT id PK
    INT order_id FK
    VARCHAR channel_code
    VARCHAR reference_id UK
    VARCHAR provider_payment_request_id UK
    VARCHAR provider_payment_id
    DECIMAL amount
    ENUM status
    TEXT qr_payload
    INT initiated_by FK
    INT payment_id FK
    DATETIME expires_at
    DATETIME settled_at
  }

  DELIVERIES {
    INT id PK
    INT order_id FK
    ENUM kind
    ENUM status
    TEXT address
    INT zone_id FK
    VARCHAR zone_name
    DECIMAL fee
    DATE scheduled_date
    VARCHAR slot_label
    INT assigned_to FK
    DATETIME dispatched_at
    DATETIME delivered_at
    VARCHAR failure_reason
  }

  DELIVERY_EVENTS {
    BIGINT id PK
    INT delivery_id FK
    VARCHAR status
    VARCHAR note
    INT changed_by FK
    DATETIME changed_at
  }

  DELIVERY_ZONES {
    INT id PK
    VARCHAR name
    VARCHAR barangay_code UK
    DECIMAL fee
    VARCHAR eta_text
    TINYINT active
  }

  SERVICES {
    TINYINT id PK
    VARCHAR code UK
    VARCHAR name
    DECIMAL price_per_kg
    DECIMAL min_kg
    TINYINT active
  }

  ADDONS {
    SMALLINT id PK
    VARCHAR code UK
    VARCHAR name
    DECIMAL price
    ENUM type
    TINYINT active
  }

  USERS {
    INT id PK
    VARCHAR username UK
    VARCHAR password_hash
    VARCHAR given_name
    VARCHAR surname
    TINYINT role_id FK
    TINYINT active
  }
```

## 5.3 Auth tables: `roles`, `permissions`, `role_permissions`, `users`

- `roles(id TINYINT PK, name UNIQUE, description)` — seeded `OWNER`, `EMPLOYEE`.
- `permissions(id SMALLINT PK, name UNIQUE, description, category)` — names like `orders:create` (inferred convention; check `seeds_v2.sql` for the seeded set).
- `role_permissions(role_id, permission_id)` — composite PK, both FKs `ON DELETE CASCADE`. Seeded: OWNER = all seeded permissions, EMPLOYEE = operational subset.
- `users(id, username UNIQUE, password_hash, given_name, middle_name, surname, role_id FK → roles ON DELETE RESTRICT, active, last_login_at, created_at, updated_at)` — passwords are bcryptjs hashes (cost 12), verified in `backend/src/models/User.js`. Seeded accounts: `owner` / `staff` (password `changeme123` — **change before any real use**). Deactivation is the `active` flag; login, `/auth/me`, and `requireAuth` all reject inactive users.

Enforcement note: `requireRole('OWNER')` is applied to the employees and settings routers (staff session gets `403`, live-verified); `requirePermission` and reports role checks are not applied to any route yet. See [07-authentication-authorization.md](07-authentication-authorization.md).

## 5.4 `customers`

`customers(id, given_name, middle_name, surname, phone, email, address, address_components, notes, created_at, updated_at)` with indexes on phone and `(surname, given_name)`. `address_components` stores the PSGC region/province/city/barangay codes + names as JSON (`{ street, regionCode, regionName, provinceCode, provinceName, cityCode, cityName, barangayCode, barangayName }`); the readable `address` line is composed server-side from it. Legacy customers keep free-text `address` with `address_components` NULL (untouched saves preserve the text). Fully wired: `Customer` model (`findById`, `findByPhone`, `search`, `createCustomer`, `updateCustomer`, `findOrCreate`, `getCustomerStats`) behind `/api/customers` endpoints and the Customers page; the intake drawer searches existing customers, links them via `customer_id`, and warns on duplicate phone numbers. `findOrCreate` remains unused (intake links explicitly instead).

## 5.5 Catalog: `services`, `addons`

- `services(id TINYINT PK, code UNIQUE, name, description, price_per_kg DECIMAL(10,2), min_kg DECIMAL(4,2) DEFAULT 3, active, sort_order, timestamps)`.
- `addons(id SMALLINT PK, code UNIQUE, name, description, price DECIMAL(10,2), type ENUM('flat','percent'), active, sort_order, timestamps)`.

`GET /api/services` serves these tables (including `id` since the 2026-12-11 fix). `/api/services/*` and `/api/addons/*` admin endpoints and the Services page are implemented (create/edit/deactivate, flat/percent add-ons).

> **Pricing is DB-driven (fixed 2026-12-11):** `computePrice` in `backend/src/utils/pricing.js` now takes `ratePerKg`, per-service `minKg`, and add-on rows (`{code, price, type}`) from these tables — flat add-ons add their price, percent add-ons add a percentage of the base. Quotes and order creation resolve rows via the `Service` model, so dynamically created services/add-ons (including uppercase codes and per-service minimums like `dry_clean` = 1 kg) work without code changes. The legacy hardcoded `SERVICE_RATES`/`ADDONS` exports remain in the util for backward compatibility but are no longer used for computation. Note: selecting both the rush *flag* and the percent-type `rush` add-on applies both surcharges — pick one in the UI flow. Covered by `backend/tests/pricing.test.js`.

## 5.6 `orders`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `INT UNSIGNED` | PK, auto-increment | |
| `claim_no` | `VARCHAR(20)` | NOT NULL, UNIQUE | `LS-YYYYMMDD-NNNN` |
| `customer_id` | `INT UNSIGNED` | NULL, FK → `customers.id` ON DELETE SET NULL | NULL = walk-in |
| `walkin_given_name` / `walkin_middle_name` / `walkin_surname` | `VARCHAR(50)` | NULL | Walk-in snapshot, parsed from one intake name field |
| `walkin_phone` | `VARCHAR(20)` | NULL | |
| `service_id` | `TINYINT UNSIGNED` | NOT NULL, FK → `services.id` ON DELETE RESTRICT | |
| `user_id` | `INT UNSIGNED` | NOT NULL, FK → `users.id` ON DELETE RESTRICT | Creating staff member |
| `fulfillment_type` | `ENUM('dropoff','pickup','delivery','pickup_and_delivery')` | NOT NULL, default `dropoff` | Added with pickup & delivery |
| `weight_kg` | `DECIMAL(6,2)` | NULL | Actual weight (billing minimum applied in pricing). NULL = pickup order awaiting the rider's doorstep weigh-in; such orders carry zero prices until weighed |
| `rush` | `TINYINT(1)` | NOT NULL, default 0 | |
| `base_price`, `addon_total`, `rush_fee`, `delivery_fee`, `total` | `DECIMAL(10,2)` | NOT NULL | **Price snapshots at order time** — later catalog edits do not rewrite history. `delivery_fee` is the sum of snapshotted leg fees |
| `weighed_at` / `weighed_by` | `DATETIME` / `INT UNSIGNED` FK → `users.id` ON DELETE SET NULL | NULL | Set when a pending pickup order's weight/price is recorded |
| `paid` | `TINYINT(1)` | NOT NULL, default 0 | Derived from `payments` coverage (pay-before-release gate on claim); retained as the reporting flag |
| `status` | `ENUM('received','washing','ready','claimed')` | NOT NULL, default `received` | |
| `notes` | `TEXT` | NULL | |
| `created_at` | `DATETIME` | NOT NULL, default CURRENT_TIMESTAMP | Set by app on insert |
| `ready_at` / `claimed_at` | `DATETIME` | NULL | Set by app on transition |

Indexes: `uk_claim_no` (unique), `idx_customer_id`, `idx_service_id`, `idx_user_id`, `idx_status`, `idx_created_at`, `idx_walkin_name`, `idx_walkin_phone`, `idx_fulfillment_type`. Removed vs v1: `customer_name`, `phone`, `service_type`, and the JSON `addons` column.

`users` also gains nullable `phone VARCHAR(20)` (shown to customers when the staff member is the assigned rider).

## 5.7 `order_addons`

`order_addons(id, order_id FK → orders ON DELETE CASCADE, addon_id FK → addons ON DELETE RESTRICT, quantity DEFAULT 1, price_at_time DECIMAL(10,2) snapshot, created_at)` with `UNIQUE(order_id, addon_id)` — one row per add-on per order (quantity column exists but stays 1 in current code).

## 5.8 `order_status_history` (renamed from v1 `status_history`)

`order_status_history(id, order_id FK → orders ON DELETE CASCADE, status ENUM, changed_by FK → users ON DELETE SET NULL, changed_at)`. One row per transition including the initial `received` row written during order creation. The initial-row + order + add-ons insert now runs in a transaction (`Order.createOrder`); status *advances* still update `orders` and insert history as separate statements (NFR-009 residual).

## 5.9 `payments`

`payments(id, order_id FK → orders ON DELETE RESTRICT, amount DECIMAL(10,2), tendered_amount DECIMAL(10,2) NULL, change_due DECIMAL(10,2) NULL, method ENUM('cash','ewallet','bank_transfer','card','other'), reference VARCHAR(100) NULL, received_by FK → users ON DELETE RESTRICT, notes, created_at)`. Semantics (wired and live-verified): one row per payment; **partial payments are rejected by policy** — every recording must settle the remaining balance in full. `amount` is the applied amount (must equal remaining), `tendered_amount` is what the customer handed over (defaults to `amount` for non-cash), and `change_due = tendered_amount − amount` is **server-computed** on insert. `orders.paid` flips to 1 when `SUM(amount) >= orders.total`; under/overpayment is rejected with `400` + transaction rollback (`Order.recordPayment`, plus a service-layer pre-check), and claiming is gated on full coverage. Upfront intake payments use the same columns via `initialPayment` on order creation (tendered must cover the total, applied = total, inserted in the creation transaction; existing DBs gain the columns via `backend/scripts/migrate-payment-tendered.js`). The drawer records payments (amount/tendered/method/reference, `receivedBy` from session) and renders history with received/change. Residual: reference is staff-entered (not system-generated), no receipts/refunds yet, and reports still derive “collected” from the `paid` flag rather than payment timestamps.

## 5.10 `business_settings` and `audit_logs`

- `business_settings` — singleton (`id = 1` enforced by CHECK): `shop_name`, `address`, `address_components` (JSON PSGC address parts, same shape as `customers.address_components`; `address` is composed server-side from it), `phone`, `email`, per-weekday `hours_*`, `timezone`, `currency`, `receipt_footer`, `delivery_enabled` (default 1), `delivery_municipality`, `delivery_municipality_code` (PSGC city/municipality code; the Settings picker lists only cities/municipalities inside the shop province, or the shop region for NCR/HUCs without provinces), `delivery_slots` (JSON array of slot labels; neutral defaults backfilled at boot), `delivery_instructions`, `updated_at`. Maintainable via `/api/settings` + the Settings page (nested `hours` payloads are flattened to `hours_<day>` columns on update — fixed after an initial silent-drop bug; delivery settings serialized as camelCase with slots parsed to an array). Public `/api/public/info` now exposes delivery-safe shop info + active zones + slots for the Landing/Intake pages (FR-103). Pricing constants (`MIN_KG` default, rush surcharge) remain in code rather than settings.
- `audit_logs(id BIGINT PK, user_id FK → users ON DELETE SET NULL, action, entity_type, entity_id, old_values JSON, new_values JSON, ip_address, user_agent, created_at)` + `AuditLog` model (`log`, `list`, `getByEntity`, …). **No code writes audit logs today** — `changed_by`/history columns carry the attribution load. Wire `AuditLog.log` into mutations or drop the claim that an audit trail beyond status history exists.

## 5.11 Data rules and known caveats

- **Money** is `DECIMAL` everywhere; API returns numbers rounded to two decimals.
- **Status** is linear: `received → washing → ready → claimed`; DB enum mirrors the app constant. Claiming requires full payment coverage (pay-before-release) and sets `claimed_at`; it no longer fabricates `paid = 1`.
- **Price snapshots:** `orders.base_price/addon_total/rush_fee/total` and `order_addons.price_at_time` freeze amounts at order time. Catalog edits must never recompute old orders.
- **Claim-number generation** uses `COUNT(*)` of today’s prefix + 1 — concurrent inserts can collide; the unique index rejects with `409`. No retry/sequence yet (FR-115).
- **Claim prefix date** uses server UTC (`toISOString()`) while reports use Asia/Manila — known midnight-boundary caveat.
- **Deletion:** deleting an order cascades to `order_addons`/`order_status_history`; `payments`, `services`, and `users` references RESTRICT deletion; customer deletion SET NULLs `orders.customer_id` (walk-in snapshot fields survive).
- **Dormant tables:** only `audit_logs` remains unwired (no writes). `payments`, `customers`, and `business_settings` are all routed and used (see §5.1).
- **Resolved:** the `conn.execute()` insert-ID handling in `Order.createOrder`/`recordPayment` now unpacks `[result, fields]` and was live-verified (create-with-add-ons `201`, partial/overpay/full payment flow with rollback).

## 5.12 Migration approach

There is still no migration framework. Current path:

1. **Fresh installs:** `npm run db:init` runs `database/schema_v2.sql`; `npm run db:seed` runs `database/seeds_v2.sql` (roles/permissions matrix, default `owner`/`staff` users, catalog, sample orders). Development only.
2. **Existing v1 databases:** apply `schema_v2.sql`, then run `node backend/scripts/migrate-v2.js` (backfills customers/services/add-ons/payments-era data from v1 columns). Back up first; test on a copy.
3. **`database/schema.sql` / `seeds.sql` (v1)** are retained for reference only — nothing executes them anymore (`init-db.js` was repointed to v2).
4. **Pickup & delivery (2026-12-18):** fresh installs get the new columns/tables from `schema_v2.sql`; existing DBs run `npm run db:migrate:delivery` (from `backend/`) or `node backend/scripts/migrate-delivery.js`. The same changes are applied idempotently at every boot by `ensureDeliverySchema()` in `backend/src/config/database.js` so Railway deploys self-heal without a migration step. Keep the three definitions in sync: `database/schema_v2.sql`, `backend/scripts/migrate-delivery.js`, `ensureDeliverySchema()`.
5. Document every future schema change here and in [11-deployment-guide.md](11-deployment-guide.md); add a versioned `ALTER` script rather than editing v2 in place once real data exists.

## 5.13 Sample data

`database/seeds_v2.sql` seeds the RBAC matrix, default users, the service/add-on catalog, business settings (with neutral delivery placeholder values), sample orders (claim numbers such as `LS-20251211-0001` used by the Playwright suite), and a placeholder delivery zone. `npm run db:seed` is for development only — never run it against production data, and change the seeded passwords (`changeme123`) immediately in any shared environment.

## 5.14 Pickup & delivery tables

- **`delivery_zones`** — `id`, `name` (PSGC barangay name), `barangay_code VARCHAR(10)` (PSGC barangay code, unique; NULL for legacy free-text zones), `fee DECIMAL(10,2)` (flat fee per leg), `eta_text` (display estimate), `active` (soft-toggle in Settings), `sort_order`, timestamps. Zones are added by picking a barangay of the configured delivery municipality; the official name is resolved server-side through the PSGC directory (fail-open to the supplied name when the directory is down). Deleting a zone is safe: `deliveries.zone_id` is `ON DELETE SET NULL` and each leg snapshots `zone_name` + `fee`.
- **`deliveries`** — one row per leg of an order (`kind ENUM('pickup','return')`), `order_id` FK → `orders` CASCADE, `status ENUM('scheduled','assigned','out_for_delivery','delivered','failed','cancelled')`, `address`, `zone_id` SET NULL, snapshotted `zone_name` / `fee`, `scheduled_date DATE`, `slot_label`, `assigned_to` FK → `users` SET NULL, `assigned_at` / `dispatched_at` / `delivered_at` / `failed_at`, `failure_reason`, `notes`, `created_by`. Indexes on order, kind+status, scheduled date, assigned rider.
- **`delivery_events`** — `id`, `delivery_id` FK → `deliveries` CASCADE, `status`, `note`, `changed_by` FK → `users` SET NULL, `changed_at`. Append-only leg history; exposed publicly as `{status, changedAt}` only.

Leg lifecycle: `scheduled → assigned → out_for_delivery → delivered`; `scheduled/assigned → cancelled`; `out_for_delivery → failed`; `failed → assigned | cancelled` (retry). `delivered`/`cancelled` are terminal. Return-leg `delivered` requires full payment (or records COD payment atomically) and moves a `ready` order to `claimed`; pickup-leg `delivered` records the doorstep weight if the order is price-pending.
