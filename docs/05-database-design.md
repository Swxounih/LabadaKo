# 05 — Database Design

## 5.1 Overview

**Implemented database:** one MySQL 8 schema named `labadako`, created by `database/schema.sql`. It currently contains two tables:

- `orders` — one row per laundry order, including pricing and payment flag.
- `status_history` — append-only audit trail of status changes.

There is **no** `users`, `roles`, `customers`, `services`, or `payments` table yet. Services and prices live in code (`backend/src/utils/pricing.js`). Customer details are embedded in `orders`.

## 5.2 Actual ERD

```mermaid
erDiagram
  ORDERS ||--o{ STATUS_HISTORY : "records"

  ORDERS {
    INT id PK
    VARCHAR claim_no UK
    VARCHAR customer_name
    VARCHAR phone
    VARCHAR service_type
    DECIMAL weight_kg
    TINYINT rush
    JSON addons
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

  STATUS_HISTORY {
    INT id PK
    INT order_id FK
    ENUM status
    DATETIME changed_at
  }
```

## 5.3 `orders`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `INT UNSIGNED` | PK, auto-increment | Internal identifier |
| `claim_no` | `VARCHAR(20)` | NOT NULL, UNIQUE | `LS-YYYYMMDD-NNNN` |
| `customer_name` | `VARCHAR(100)` | NOT NULL | Free text |
| `phone` | `VARCHAR(20)` | NULL | Optional; empty string used by the app |
| `service_type` | `VARCHAR(30)` | NOT NULL | `wash_only`, `wash_dry`, `wash_dry_fold`, `dry_clean`, `ironing` |
| `weight_kg` | `DECIMAL(6,2)` | NOT NULL | Actual weight; pricing applies a 3 kg minimum |
| `rush` | `TINYINT(1)` | NOT NULL, default 0 | Boolean |
| `addons` | `JSON` | NOT NULL, default `[]` | Array of add-on keys |
| `base_price` | `DECIMAL(10,2)` | NOT NULL | Billable kg × rate |
| `addon_total` | `DECIMAL(10,2)` | NOT NULL, default 0 | Flat add-on sum |
| `rush_fee` | `DECIMAL(10,2)` | NOT NULL, default 0 | 25% of base when rush |
| `total` | `DECIMAL(10,2)` | NOT NULL | base + add-ons + rush |
| `paid` | `TINYINT(1)` | NOT NULL, default 0 | Full-payment flag only |
| `status` | `ENUM('received','washing','ready','claimed')` | NOT NULL, default `received` | Linear lifecycle |
| `notes` | `TEXT` | NULL | Free text |
| `created_at` | `DATETIME` | NOT NULL, default CURRENT_TIMESTAMP | Set by the app on insert |
| `ready_at` | `DATETIME` | NULL | Set when status becomes `ready` |
| `claimed_at` | `DATETIME` | NULL | Set when status becomes `claimed` |

Indexes: `uk_claim_no` (unique), `idx_status`, `idx_created_at`, `idx_customer_name`, `idx_phone`.

## 5.4 `status_history`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `INT UNSIGNED` | PK, auto-increment | |
| `order_id` | `INT UNSIGNED` | NOT NULL, FK → `orders.id` ON DELETE CASCADE | |
| `status` | `ENUM('received','washing','ready','claimed')` | NOT NULL | |
| `changed_at` | `DATETIME` | NOT NULL, default CURRENT_TIMESTAMP | Explicit timestamp passed by the app |

Indexes: `idx_order_id`, `idx_changed_at`. There is one history row per transition; the initial `received` row is inserted with the order.

## 5.5 Data rules and known caveats

- **Money** is stored as `DECIMAL`, never floating point. The API returns numbers rounded to two decimals.
- **Status** is linear: `received → washing → ready → claimed`. The database enum mirrors the application constant.
- **Claimed implies paid**: the status update to `claimed` sets `paid = 1`.
- **Claim-number generation** uses `COUNT(*)` of today’s prefix + 1. Two simultaneous inserts could compute the same number; the unique index would reject one with a `409`. A dedicated sequence or retry is a future improvement.
- **Claim prefix date** is derived from the server’s UTC date (`toISOString()`), while reports use Asia/Manila. Around midnight PHT the prefix can differ from the shop-local date. Documented for correction.
- **Foreign key cascade**: deleting a test order removes its history rows.
- No soft deletes, no `updated_at`, and no user audit columns yet.

## 5.6 Proposed schema evolution (PLANNED)

The following tables are **not created**. They are evaluated against MVP needs; the recommendation is to add them incrementally, not all at once.

| Table | Purpose | MVP recommendation |
|---|---|---|
| `users` | Staff login, password hash, role, active flag | **Add first.** Can use a `role` enum (`OWNER`, `EMPLOYEE`) instead of separate role tables. |
| `customers` | Reusable customer identity and contact details | Add after auth; link orders with `customer_id` while keeping a snapshot of the name/phone at order time. |
| `services` | Editable service catalog and per-kg price | Add when service management becomes a requirement; seed from current constants. |
| `payments` | One row per payment, amount, method, reference, timestamp | Add when partial payments/receipts are approved. |
| `order_items` | Multiple services or add-ons per order with quantities | Keep deferred; current orders have one service and a JSON add-on list. |
| `roles`, `permissions`, `role_permissions` | Full configurable RBAC | Overkill for two fixed roles. Prefer a role enum until finer permissions are proven necessary. |
| `order_status_history` | Rename of current `status_history` | Optional; current table already serves the purpose. |

### Proposed minimal ERD after auth

```mermaid
erDiagram
  USERS ||--o{ ORDERS : "processed by"
  CUSTOMERS ||--o{ ORDERS : "places"
  SERVICES ||--o{ ORDERS : "selected for"
  ORDERS ||--o{ STATUS_HISTORY : "records"
  ORDERS ||--o{ PAYMENTS : "settled by"

  USERS {
    INT id PK
    VARCHAR username UK
    VARCHAR password_hash
    ENUM role
    TINYINT active
  }

  CUSTOMERS {
    INT id PK
    VARCHAR full_name
    VARCHAR phone
  }

  SERVICES {
    INT id PK
    VARCHAR code UK
    VARCHAR label
    DECIMAL price_per_kg
    TINYINT active
  }

  PAYMENTS {
    INT id PK
    INT order_id FK
    DECIMAL amount
    VARCHAR method
    VARCHAR reference
    DATETIME paid_at
  }
```

### Migration approach

There is no migration tool. Until one is added:

1. Update `database/schema.sql` for fresh installs.
2. Add an idempotent `ALTER TABLE` script or a versioned SQL file for existing databases.
3. Document the change in this file and in [11-deployment-guide.md](11-deployment-guide.md).
4. Back up the database before applying changes to real data.

## 5.7 Sample data

`database/seeds.sql` inserts five illustrative orders (one claimed, two ready, one washing, one received) with fixed claim numbers. `npm run db:seed` is intended for development only; it should not be run against production data without review.
