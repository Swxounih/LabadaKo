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

1. **403 enforcement is partial.** `requireRole('OWNER')` **is** applied to `/api/employees` and `/api/settings` (live-verified: staff session → `403`, owner → `200`), mirrored by the frontend `RequireOwner` guard and sidebar hiding. But reports remain open to any authenticated user (OWNER decision pending) and services management is all-staff by design; `requirePermission` is still applied nowhere.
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
| Self-service profile | Any signed-in user can edit own given/middle/surname (`PATCH /api/auth/me`, name fields whitelisted — role/active/username in body ignored) and change own password with current-password verification (`POST /api/auth/change-password`, min 8 chars, session regenerated) | IMPLEMENTED (both roles) |
| Password recovery | **No self-service recovery.** Staff who forgot their password must be reset by the OWNER via `PATCH /api/employees/:id/password` (OWNER-only, min 8); the Employees page has a Reset password drawer for this. Owner resets do not invalidate the employee's other existing sessions (in-memory store limitation) | IMPLEMENTED (owner-assisted only, by design) |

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

`User.getUserPermissions(userId)` resolves the effective set; the frontend receives permission names in `login`/`me` responses and `useAuth` exposes `hasPermission`/`hasRole`. UI gating today is role-based (sidebar owner section + `RequireOwner` route guard); no UI gates on individual permission names yet.

## 7.6 Permission matrix (seeded; OWNER routes enforced, rest pending)

`✓` = allowed in seed; `—` = not granted. Enforcement today: employees/settings are OWNER-enforced (`requireRole`); everything else is login-only. `requirePermission` remains unapplied.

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
| Manage customers | ✓ | ? | Login only (endpoints exist) |
| Manage services and prices | ✓ | — (seed) | Login only **by design** — services admin is all-staff in UI/API |
| Manage employees and roles | ✓ | — | **OWNER enforced (403)** |
| System settings | ✓ | — | **OWNER enforced (403)** |

Open business decisions carried over: may every employee take payments? view revenue? edit customer contacts? (Defaults should follow the seeded matrix; route enforcement must match it.)

## 7.7 Database (implemented)

See [05-database-design.md](05-database-design.md) §5.3 for the full v2 auth tables. Summary: `roles` (seeded OWNER/EMPLOYEE) ← `users.role_id` (FK RESTRICT); `permissions` ↔ `role_permissions` (composite PK, CASCADE); `users` carries decomposed name fields, bcrypt `password_hash`, `active`, `last_login_at`. Optional future columns: `failed_attempts`, `locked_until`, `must_change_password`, `email`, `phone`.

## 7.8 Protected routes (current behavior)

### Frontend

| Route | Access | Current behavior |
|---|---|---|
| `/` | Public | Open (renders through App-level `PublicLayout` with `<Outlet />`) |
| `/track` | Public | Open (blank-page layout bug fixed: `Tracking` no longer wraps itself in the shared outlet layout) |
| `/login` | Public | Login page; on success navigates to the intended destination or `/dashboard` |
| `/dashboard` | OWNER, EMPLOYEE | `RequireAuth` guard → redirect `/login` |
| `/orders` | OWNER, EMPLOYEE | `RequireAuth` guard |
| `/reports` | OWNER, EMPLOYEE (intended OWNER) | `RequireAuth` guard only — no role check |
| `/profile` | OWNER, EMPLOYEE | Self-service name + password change (topbar user menu → Profile) |

There is still no `403` screen; `RequireOwner` redirects non-owners to `/dashboard` instead (API returns `403` if called directly).

### API

| Endpoint group | Current access |
|---|---|
| `GET /health`, `GET /api/services`, `POST /api/quote`, `POST /api/change`, `GET /api/track/:claimNo` | Public |
| `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me` | Public (`/me` self-invalidates with 401 when unauthenticated/inactive) |
| `PATCH /api/auth/me`, `POST /api/auth/change-password` | Authenticated (self; identity from session, current password required for the latter) |
| `GET/POST /api/orders`, `GET /api/orders/:id`, `GET /api/orders/stats`, `PATCH …/status`, `POST/GET …/payments`, `PATCH …/pay` | Authenticated staff (`requireAuth` → 401) |
| `GET /api/reports/*` | Authenticated staff — intended OWNER-only, currently unenforced (decision pending) |
| `/api/employees/*`, `/api/settings` | **OWNER only** (`requireRole` → 403 for EMPLOYEE; live-verified) |
| `/api/customers/*`, `/api/services` admin, `/api/services/addons` | Authenticated staff |

## 7.9 Middleware (implemented, partially applied)

`backend/src/middleware/auth.js` exports:

- `requireAuth` — **applied** to the protected router (orders + reports). Verifies session → loads active user → attaches `req.user`; destroys session and returns 401 for missing/invalid/inactive.
- `requireRole(...roles)` — implemented (403 on mismatch), **applied** to `/api/employees` and `/api/settings` with `('OWNER')`.
- `requirePermission(name)` — implemented via `User.hasPermission`, **applied nowhere**.
- `optionalAuth` — implemented, unused.

Hardening task: mount `requirePermission('reports:view')` (or OWNER role check) on the reports router, decide the per-route matrix from §7.6, then hide/disable actions the API would reject. The frontend already receives the permission list, so gating UI on `hasPermission` is cheap once the matrix is enforced server-side.

## 7.10 Unauthorized handling

- **401:** no/invalid session → API returns `{error}`; frontend `useAuth` clears state and `RequireAuth` redirects to `/login`.
- **403:** returned by OWNER-only routes (employees/settings) when an EMPLOYEE session calls them. The frontend currently redirects non-owners to `/dashboard` via `RequireOwner` rather than rendering a 403 screen — acceptable, but a dedicated “not allowed” view would be clearer than a silent redirect for direct links.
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
