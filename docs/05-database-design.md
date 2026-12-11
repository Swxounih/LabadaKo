# 05 — Database Design

## 5.1 Overview

**Implemented database:** one MySQL 8 schema named `labadako`, created by `database/schema_v2.sql` (`npm run db:init`). It contains **13 tables**:

| Group | Tables |
|---|---|
| Auth & authorization | `roles`, `permissions`, `role_permissions`, `users` |
| Customers | `customers` |
| Catalog | `services`, `addons` |
| Orders | `orders`, `order_addons`, `order_status_history` |
| Payments | `payments` |
| System | `business_settings` (singleton), `audit_logs` |

**What is actually used today** (important — schema landing ≠ wired up):

- **Fully used:** `roles`/`users` (login, session auth), `services`/`addons` (catalog endpoint — see pricing caveat), `orders`, `order_addons`, `order_status_history`.
- **Created but unreachable:** `payments` — table, `Payment` model, and record/get logic in `Order` exist, but the HTTP routes were never registered in `backend/src/routes/orderRoutes.js`. Orders still carry the boolean `paid` flag and the legacy `PATCH /orders/:id/pay` writes no payment row.
- **Created but unused by any route/UI:** `customers` (model exists; intake always creates walk-ins), `business_settings` + `Settings` model, `audit_logs` + `AuditLog` model. No code currently writes audit logs.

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
    DECIMAL weight_kg
    TINYINT rush
    DECIMAL base_price
    DECIMAL addon_total
    DECIMAL rush_fee
    DECIMAL total
    TINYINT paid
    ENUM status
    TEXT notes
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
    ENUM method
    VARCHAR reference
    INT received_by FK
    TEXT notes
    DATETIME created_at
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

Enforcement note: `requireRole`/`requirePermission` middleware exists (`backend/src/middleware/auth.js`) but is applied to **no route** today — any authenticated user reaches every staff endpoint. See [07-authentication-authorization.md](07-authentication-authorization.md).

## 5.4 `customers`

`customers(id, given_name, middle_name, surname, phone, email, address, notes, created_at, updated_at)` with indexes on phone and `(surname, given_name)`. `backend/src/models/Customer.js` implements `findById`, `findByPhone`, `search`, `createCustomer`, `updateCustomer`, `findOrCreate`, `getCustomerStats` — but no route or UI calls them, and the intake drawer always submits `customerId: null` (walk-in path). Treat the registry as dormant until endpoints/UI land.

## 5.5 Catalog: `services`, `addons`

- `services(id TINYINT PK, code UNIQUE, name, description, price_per_kg DECIMAL(10,2), min_kg DECIMAL(4,2) DEFAULT 3, active, sort_order, timestamps)`.
- `addons(id SMALLINT PK, code UNIQUE, name, description, price DECIMAL(10,2), type ENUM('flat','percent'), active, sort_order, timestamps)`.

`GET /api/services` serves these tables (including `id` since the 2026-12-11 fix). `Service` model CRUD exists, but there are no admin endpoints/UI yet.

> **Pricing divergence caveat (known defect):** price *computation* does **not** read these tables. `computePrice` in `backend/src/utils/pricing.js` still uses hardcoded `SERVICE_RATES`/`ADDONS`, `MIN_KG = 3`, and `RUSH_SURCHARGE = 0.25`. Consequences, live-verified 2026-12-11:
> - DB prices (e.g. `wash_dry` ₱70/kg, `wash_dry_fold` ₱90/kg, `fabric_conditioner` ₱20) are displayed by the catalog/intake but quotes charge hardcoded rates (₱45/₱60/₱15).
> - DB-only add-on codes (`special_detergent`, percent-type `rush`) are unknown to the calculator.
> - Per-service `min_kg` (e.g. `dry_clean` = 1) is ignored; the global 3 kg minimum always applies.
> - Passing add-on objects (what v2 code sends) fails with `400 Unknown add-on: [object Object]`.
>
> Fixing this (DB-driven `computePrice`) is the top Phase 1/6 follow-up. See [MVP-CHECKLIST.md](MVP-CHECKLIST.md).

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
| `weight_kg` | `DECIMAL(6,2)` | NOT NULL | Actual weight (billing minimum applied in pricing, caveat above) |
| `rush` | `TINYINT(1)` | NOT NULL, default 0 | |
| `base_price`, `addon_total`, `rush_fee`, `total` | `DECIMAL(10,2)` | NOT NULL | **Price snapshots at order time** — later catalog edits do not rewrite history |
| `paid` | `TINYINT(1)` | NOT NULL, default 0 | Retained v1 flag; claimed ⇒ paid; not yet derived from `payments` |
| `status` | `ENUM('received','washing','ready','claimed')` | NOT NULL, default `received` | |
| `notes` | `TEXT` | NULL | |
| `created_at` | `DATETIME` | NOT NULL, default CURRENT_TIMESTAMP | Set by app on insert |
| `ready_at` / `claimed_at` | `DATETIME` | NULL | Set by app on transition |

Indexes: `uk_claim_no` (unique), `idx_customer_id`, `idx_service_id`, `idx_user_id`, `idx_status`, `idx_created_at`, `idx_walkin_name`, `idx_walkin_phone`. Removed vs v1: `customer_name`, `phone`, `service_type`, and the JSON `addons` column.

## 5.7 `order_addons`

`order_addons(id, order_id FK → orders ON DELETE CASCADE, addon_id FK → addons ON DELETE RESTRICT, quantity DEFAULT 1, price_at_time DECIMAL(10,2) snapshot, created_at)` with `UNIQUE(order_id, addon_id)` — one row per add-on per order (quantity column exists but stays 1 in current code).

## 5.8 `order_status_history` (renamed from v1 `status_history`)

`order_status_history(id, order_id FK → orders ON DELETE CASCADE, status ENUM, changed_by FK → users ON DELETE SET NULL, changed_at)`. One row per transition including the initial `received` row written during order creation. The initial-row + order + add-ons insert now runs in a transaction (`Order.createOrder`); status *advances* still update `orders` and insert history as separate statements (NFR-009 residual).

## 5.9 `payments`

`payments(id, order_id FK → orders ON DELETE RESTRICT, amount DECIMAL(10,2), method ENUM('cash','ewallet','bank_transfer','card','other'), reference VARCHAR(100) NULL, received_by FK → users ON DELETE RESTRICT, notes, created_at)`. Semantics when wired: one row per payment (partial payments allowed), `orders.paid` flips to 1 when `SUM(amount) >= orders.total` (logic in `Order.recordPayment`). **Today this is unreachable:** no routes are registered for `POST`/`GET /api/orders/:id/payments`, the frontend never calls them, and the legacy mark-paid path writes no row. Reports therefore still derive “collected” from the `paid` flag rather than payment timestamps.

## 5.10 `business_settings` and `audit_logs`

- `business_settings` — singleton (`id = 1` enforced by CHECK): `shop_name`, `address`, `phone`, `email`, per-weekday `hours_*`, `timezone`, `currency`, `receipt_footer`, `updated_at`. The `Settings` model exists but nothing reads this table; the landing page shows no address/hours/contact (FR-103) and pricing still uses constants instead of settings.
- `audit_logs(id BIGINT PK, user_id FK → users ON DELETE SET NULL, action, entity_type, entity_id, old_values JSON, new_values JSON, ip_address, user_agent, created_at)` + `AuditLog` model (`log`, `list`, `getByEntity`, …). **No code writes audit logs today** — `changed_by`/history columns carry the attribution load. Wire `AuditLog.log` into mutations or drop the claim that an audit trail beyond status history exists.

## 5.11 Data rules and known caveats

- **Money** is `DECIMAL` everywhere; API returns numbers rounded to two decimals.
- **Status** is linear: `received → washing → ready → claimed`; DB enum mirrors the app constant. Claimed ⇒ `paid = 1` and `claimed_at` set.
- **Price snapshots:** `orders.base_price/addon_total/rush_fee/total` and `order_addons.price_at_time` freeze amounts at order time. Catalog edits must never recompute old orders.
- **Claim-number generation** uses `COUNT(*)` of today’s prefix + 1 — concurrent inserts can collide; the unique index rejects with `409`. No retry/sequence yet (FR-115).
- **Claim prefix date** uses server UTC (`toISOString()`) while reports use Asia/Manila — known midnight-boundary caveat.
- **Deletion:** deleting an order cascades to `order_addons`/`order_status_history`; `payments`, `services`, and `users` references RESTRICT deletion; customer deletion SET NULLs `orders.customer_id` (walk-in snapshot fields survive).
- **Dormant tables:** `payments` (unrouted), `customers` (model only), `business_settings`/`audit_logs` (models unused) — see §5.1. Do not report these as features until routes/UI exist.
- **Suspect code to verify:** `Order.createOrder`/`recordPayment` use the raw `conn.execute()` result as the insert ID instead of unpacking `[OkPacket, fields]` — live authenticated create must be re-tested end-to-end before trusting persistence (the Playwright create assertion is too weak to prove it).

## 5.12 Migration approach

There is still no migration framework. Current path:

1. **Fresh installs:** `npm run db:init` runs `database/schema_v2.sql`; `npm run db:seed` runs `database/seeds_v2.sql` (roles/permissions matrix, default `owner`/`staff` users, catalog, sample orders). Development only.
2. **Existing v1 databases:** apply `schema_v2.sql`, then run `node backend/scripts/migrate-v2.js` (backfills customers/services/add-ons/payments-era data from v1 columns). Back up first; test on a copy.
3. **`database/schema.sql` / `seeds.sql` (v1)** are retained for reference only — nothing executes them anymore (`init-db.js` was repointed to v2).
4. Document every future schema change here and in [11-deployment-guide.md](11-deployment-guide.md); add a versioned `ALTER` script rather than editing v2 in place once real data exists.

## 5.13 Sample data

`database/seeds_v2.sql` seeds the RBAC matrix, default users, the service/add-on catalog, business settings, and sample orders (claim numbers such as `LS-20251211-0001` used by the Playwright suite). `npm run db:seed` is for development only — never run it against production data, and change the seeded passwords (`changeme123`) immediately in any shared environment.
