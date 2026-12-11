# 07 — Authentication and Authorization

## 7.1 Current state (implemented, with gaps)

**Authentication is implemented** (landed with the v2 schema migration, 2026-12-11):

- `users`/`roles`/`permissions`/`role_permissions` tables (`database/schema_v2.sql`), seeded with `OWNER`/`EMPLOYEE` roles, a permission matrix, and default accounts `owner` and `staff` (password `changeme123` — change immediately in any shared environment).
- Login/logout/me: `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me` (`backend/src/controllers/authController.js`), sessions via `express-session` (`labadako.sid` cookie, `backend/src/server.js`).
- Passwords hashed with **bcryptjs (cost 12)**, verified with `bcrypt.compare` (`backend/src/models/User.js`).
- `requireAuth` protects the orders and reports routers and returns `401` (live-verified). Public by design: catalog (`/api/services`), `/api/quote`, `/api/change`, `/api/track/:claimNo`, `/api/auth/*`, `/health`.
- Frontend: `/login` page (`frontend/src/pages/Login.jsx`), `useAuth` hook, `RequireAuth` route guard redirecting to `/login` with the intended destination preserved, user menu + sign-out in the topbar. Playwright-verified (login, redirect, logout tests pass).
- Attribution: `orders.user_id` and `order_status_history.changed_by` record the acting user (one exception: `OrderDetailDrawer` still passes a hardcoded `changedBy = 1`).

**Still missing (do not describe the system as fully secured):**

1. **No 403 enforcement.** `requireRole`/`requirePermission` middleware exists in `backend/src/middleware/auth.js` but is applied to **no route** (the reports OWNER check in `routes/index.js` is commented out). Any authenticated employee can use every staff endpoint, including reports.
2. **No idle-session expiry.** The session cookie has an 8-hour `maxAge`; nothing enforces an idle timeout (FR-005 partial).
3. **No login rate-limiting or failure recording.** Unlimited password guessing against `/api/auth/login`; failed attempts are not counted or locked (the `failed_attempts`/`locked_until` columns were never added).
4. **Logout cookie mismatch (minor).** Logout destroys the server session but clears cookie name `connect.sid` while the actual cookie is `labadako.sid` — browsers keep a dead cookie; harmless today, fix with the hardening pass.
5. **Sessions are in-memory** (`express-session` default store): restarts log everyone out and multi-instance deployment won't share sessions. Fine for one local process; use a durable store before scaling.

**Consequence:** safe for local/trusted-network use. Not safe to expose publicly until items 1–3 are closed (see [11-deployment-guide.md](11-deployment-guide.md)).

## 7.2 Implemented authentication flow

1. User submits username and password to `POST /api/auth/login`.
2. Server looks up the user by username (with hash), verifies with bcrypt, rejects inactive accounts. Errors are generic: `Invalid username or password`.
3. On success the server sets `req.session.userId`/`role`, sets the session cookie (`HttpOnly`, `SameSite=Lax`, `Secure` only when `NODE_ENV=production`), updates `last_login_at`, and returns `{ user, permissions }` (user object excludes `password_hash`).
4. The SPA calls `GET /api/auth/me` on load/navigation (`useAuth`) to restore state; `401` clears user state and `RequireAuth` redirects to `/login`.
5. Protected API requests include the cookie automatically (`credentials: 'include'` in `frontend/src/services/api.js`).
6. `POST /api/auth/logout` destroys the session server-side.

Note the frontend calls `useAuth()` independently in several components (no shared auth context), so `/auth/me` is fetched per-component — functional, but wasteful; a context provider is the cleanup task.

## 7.3 Login and logout requirements (status)

| Requirement | Detail | Status |
|---|---|---|
| Login identifier | Username (email not supported) | IMPLEMENTED |
| Password | bcryptjs, cost 12; seeded password must be changed | IMPLEMENTED |
| Error message | “Invalid username or password” — never reveal which field was wrong | IMPLEMENTED |
| Rate limiting | Limit attempts per IP/account with lockout/backoff | **PLANNED — missing** |
| Session lifetime | 8-hour cookie `maxAge`; no idle timeout | PARTIALLY IMPLEMENTED |
| Logout | Server-side session destruction | IMPLEMENTED (cookie-name bug, §7.1.4) |
| Deactivated users | Login, `/me`, and `requireAuth` all reject inactive users and destroy the session | IMPLEMENTED |
| Audit | `last_login_at` recorded; failed attempts **not** recorded | PARTIALLY IMPLEMENTED |

## 7.4 Password security

- Plaintext passwords are never stored or logged; only bcrypt hashes persist.
- `password_hash` is stripped from every API response (`toUser` omits it; login destructures it out explicitly).
- Seeded demo password `changeme123` for `owner`/`staff` — rotate before any non-local use; there is no forced-change flag yet.
- No password reset flow exists. Adding one needs a one-time token design — do not email existing passwords.
- Hashing cost is fixed at 12 in `User.createUser`/`changePassword`; there is no minimum-length policy enforced on creation/login yet (login only checks presence).

## 7.5 Roles (implemented)

Full RBAC tables were implemented (the earlier “role enum is enough” recommendation in this document's previous revision was not taken):

| Role | Description | Seeded permissions |
|---|---|---|
| `OWNER` | Shop owner / administrator | All seeded permissions |
| `EMPLOYEE` | Counter staff | Operational subset (see `seeds_v2.sql`) |

`User.getUserPermissions(userId)` resolves the effective set; the frontend receives permission names in `login`/`me` responses and `useAuth` exposes `hasPermission`/`hasRole` — but **no UI currently gates actions on them**, and no API route enforces them (§7.1.1).

## 7.6 Permission matrix (seeded, not yet enforced)

`✓` = allowed in seed; `—` = not granted. **Enforcement is the pending work** — until routes call `requirePermission`, these are data only.

| Capability | OWNER | EMPLOYEE | Enforced? |
|---|---|---|---|
| View dashboard | ✓ | ✓ | Login only |
| View orders and details | ✓ | ✓ | Login only |
| Create orders | ✓ | ✓ | Login only |
| Advance order status | ✓ | ✓ | Login only |
| Mark order paid / record payment | ✓ | ? (seed dependent) | Login only |
| Cancel/void an order | ✓ | — | Feature does not exist |
| View sales reports | ✓ | ? | **No — reports open to any authenticated user** (OWNER check commented out) |
| View unclaimed report | ✓ | ✓ | Login only |
| Manage customers | ✓ | ? | No endpoints exist yet |
| Manage services and prices | ✓ | — | No admin endpoints exist yet |
| Manage employees and roles | ✓ | — | No endpoints exist yet |
| System settings | ✓ | — | No endpoints exist yet |

Open business decisions carried over: may every employee take payments? view revenue? edit customer contacts? (Defaults should follow the seeded matrix; route enforcement must match it.)

## 7.7 Database (implemented)

See [05-database-design.md](05-database-design.md) §5.3 for the full v2 auth tables. Summary: `roles` (seeded OWNER/EMPLOYEE) ← `users.role_id` (FK RESTRICT); `permissions` ↔ `role_permissions` (composite PK, CASCADE); `users` carries decomposed name fields, bcrypt `password_hash`, `active`, `last_login_at`. Optional future columns: `failed_attempts`, `locked_until`, `must_change_password`, `email`, `phone`.

## 7.8 Protected routes (current behavior)

### Frontend

| Route | Access | Current behavior |
|---|---|---|
| `/` | Public | Open (renders through App-level `PublicLayout` with `<Outlet />`) |
| `/track` | Public | Open — **currently blank**: `Tracking` wraps itself in the shared `PublicLayout`, which now renders `<Outlet />` instead of children, discarding the page content. Fix by choosing one layout pattern (see checklist Phase 8) |
| `/login` | Public | Login page; on success navigates to the intended destination or `/dashboard` |
| `/dashboard` | OWNER, EMPLOYEE | `RequireAuth` guard → redirect `/login` |
| `/orders` | OWNER, EMPLOYEE | `RequireAuth` guard |
| `/reports` | OWNER, EMPLOYEE (intended OWNER) | `RequireAuth` guard only — no role check |

There is still no `403` screen; insufficient-permission handling doesn't exist because permissions aren't enforced.

### API

| Endpoint group | Current access |
|---|---|
| `GET /health`, `GET /api/services`, `POST /api/quote`, `POST /api/change`, `GET /api/track/:claimNo` | Public |
| `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me` | Public (`/me` self-invalidates with 401 when unauthenticated/inactive) |
| `GET/POST /api/orders`, `GET /api/orders/:id`, `GET /api/orders/stats`, `PATCH …/status`, `PATCH …/pay` | Authenticated staff (`requireAuth` → 401). Note: `POST/GET /api/orders/:id/payments` handlers exist in the controller but **no routes are registered** |
| `GET /api/reports/*` | Authenticated staff — intended OWNER-only, currently unenforced |
| Employee/customer/service management | **Endpoints do not exist** (model layer only) |

## 7.9 Middleware (implemented, partially applied)

`backend/src/middleware/auth.js` exports:

- `requireAuth` — **applied** to the protected router (orders + reports). Verifies session → loads active user → attaches `req.user`; destroys session and returns 401 for missing/invalid/inactive.
- `requireRole(...roles)` — implemented (403 on mismatch), **applied nowhere**.
- `requirePermission(name)` — implemented via `User.hasPermission`, **applied nowhere**.
- `optionalAuth` — implemented, unused.

Hardening task: mount `requirePermission('reports:view')` (or OWNER role check) on the reports router, decide the per-route matrix from §7.6, then hide/disable actions the API would reject. The frontend already receives the permission list, so gating UI on `hasPermission` is cheap once the matrix is enforced server-side.

## 7.10 Unauthorized handling

- **401:** no/invalid session → API returns `{error}`; frontend `useAuth` clears state and `RequireAuth` redirects to `/login`.
- **403:** defined in middleware but currently unreachable on real routes (nothing applies the checks). When enforcement lands, the frontend needs a “not allowed” path — not a login loop.
- Public tracking/catalog/quote must never require a session.
- API errors must not include stack traces, SQL, or password details (production mode hides 500 details).
- Auth failures and denials are **not yet logged** with timestamp/IP/route (no structured auth logging, no `audit_logs` writes) — add with the rate-limiting work.

## 7.11 Decisions still to confirm

1. Can every employee mark payments / record payments, or only a cashier role?
2. Can employees view revenue and sales reports (currently yes in practice — decide and enforce)?
3. Can employees edit customer contact details?
4. Is cancellation allowed, and who may perform it?
5. Idle timeout value (proposed 30 min) and absolute lifetime (proposed 8–12 h)?
6. Login lockout policy (attempts, window, duration) and where failures are recorded?
7. Session store for production (durable/external vs in-memory)?

Record answers here, then close the gaps in §7.1. The checklist for this work is [MVP-CHECKLIST.md](MVP-CHECKLIST.md) Phase 3.

## 7.12 Resolved decisions (implemented as built)

- Username (not email) is the login identifier.
- Server-side sessions with HttpOnly cookies (not JWT).
- Full RBAC tables (`roles`/`permissions`/`role_permissions`) instead of a role enum.
- Deactivated employees keep historical attribution (`orders.user_id` retained; deactivation ≠ deletion).
- bcrypt (bcryptjs, cost 12) rather than Argon2id.
