# 07 — Authentication and Authorization

## 7.1 Current state (important)

**Authentication and authorization are NOT implemented.** The repository contains:

- No `users` table, no password hashes, and no role columns.
- No login/logout page or API.
- No session, cookie, JWT, or API-key handling.
- No authentication middleware on staff endpoints.
- No role checks on frontend routes.

Every staff page (`/dashboard`, `/orders`, `/reports`) and every write endpoint can be opened by anyone who can reach the server. The CORS configuration allows credentials, but nothing issues or verifies them.

**Consequence:** the application is suitable for local development only. Do not deploy it to a public network until this document’s Phase 1 items are implemented.

## 7.2 Target authentication flow

The proposed design uses an **HttpOnly session cookie** because the SPA and API are expected to be served from the same origin in production, and it avoids storing tokens in JavaScript-accessible storage.

1. User submits username and password to `POST /api/auth/login`.
2. Server looks up an active user and verifies the password hash.
3. On success, the server creates a session and sets an `HttpOnly`, `Secure` (production), `SameSite=Lax` cookie.
4. The SPA calls `GET /api/auth/me` to load the current user and role.
5. Protected API requests include the cookie automatically.
6. `POST /api/auth/logout` destroys the session and clears the cookie.
7. Sessions expire after an idle timeout and an absolute lifetime.

A JWT access-token alternative is acceptable, but then the team must decide where to store it and how to handle refresh/revocation. The session-cookie approach is recommended for this MVP.

## 7.3 Login and logout requirements

| Requirement | Detail |
|---|---|
| Login identifier | Username or email (decide one; username is simpler for a single shop) |
| Password | Minimum 8 characters; hashed with Argon2id or bcrypt (cost ≥ 12) |
| Error message | “Invalid username or password” — never reveal which was wrong |
| Rate limiting | Limit login attempts per IP and per account; add a short lockout/backoff |
| Session lifetime | Proposed: 30 minutes idle, 8–12 hours absolute |
| Logout | Server-side invalidation, not just clearing client state |
| Deactivated users | Login rejected; existing sessions invalidated |
| Audit | Record last login time and failed-attempt counters (optional for MVP) |

## 7.4 Password security

- Never store or log plaintext passwords.
- Use a unique salt per password (provided by Argon2/bcrypt).
- Do not email or display existing passwords; password reset should use a one-time token.
- Compare hashes with the library’s constant-time verify function.
- Enforce a modest minimum length and reject common passwords; avoid overly complex composition rules.
- Keep hashing parameters in configuration so they can be raised over time.

## 7.5 Proposed roles

| Role | Description |
|---|---|
| `OWNER` | Shop owner or administrator. Full access. |
| `EMPLOYEE` | Counter staff. Operational access only. |

The two-role model is enough for the MVP. A separate `roles`/`permissions` schema is not recommended until finer-grained, configurable permissions are proven necessary.

## 7.6 Proposed permission matrix

`✓` = allowed; `—` = denied; `?` = needs business confirmation.

| Capability | OWNER | EMPLOYEE | Notes |
|---|---|---|---|
| View dashboard | ✓ | ✓ | Employee dashboard may hide revenue totals |
| View orders and details | ✓ | ✓ | |
| Create orders | ✓ | ✓ | |
| Advance order status | ✓ | ✓ | |
| Mark order paid / record payment | ✓ | ? | “When authorized”; decide whether all employees may take payment |
| Cancel/void an order | ✓ | — | Requires a reason and audit trail |
| View sales reports | ✓ | ? | Likely owner-only; employee may see daily operational counts |
| View unclaimed report | ✓ | ✓ | Operational |
| Manage customers | ✓ | ? | Decide whether employees may edit contact details |
| Manage services and prices | ✓ | — | Owner-only |
| Manage employees and roles | ✓ | — | Owner-only |
| System settings | ✓ | — | Owner-only |

These decisions must be confirmed before implementation. The permission matrix is the source of truth for middleware and route guards.

## 7.7 Proposed database changes

```sql
-- PLANNED — not part of the current schema
CREATE TABLE users (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(50) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  full_name VARCHAR(100) NOT NULL,
  role ENUM('OWNER', 'EMPLOYEE') NOT NULL DEFAULT 'EMPLOYEE',
  active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_login_at DATETIME NULL
);
```

Optional future columns: `email`, `phone`, `failed_attempts`, `locked_until`, `must_change_password`. See [05-database-design.md](05-database-design.md) for the wider schema proposal.

## 7.8 Protected routes

### Frontend

| Route | Access | Current behavior |
|---|---|---|
| `/` | Public | Open |
| `/track` | Public | Open |
| `/login` | Public | Does not exist yet |
| `/dashboard` | OWNER, EMPLOYEE | Open — no guard |
| `/orders` | OWNER, EMPLOYEE | Open — no guard |
| `/reports` | OWNER (proposed) | Open — no guard |

A planned `RequireAuth` wrapper should redirect unauthenticated users to `/login`, preserve the intended destination, and show a `403` screen for insufficient roles.

### API

| Endpoint group | Proposed access |
|---|---|
| `GET /health`, `GET /api/services`, `POST /api/quote`, `POST /api/change`, `GET /api/track/:claimNo` | Public |
| `GET /api/orders`, `GET /api/orders/:id`, `GET /api/orders/stats` | Authenticated staff |
| `POST /api/orders`, `PATCH /api/orders/:id/status`, `PATCH /api/orders/:id/pay` | Authenticated staff (role depends on matrix) |
| `GET /api/reports/*` | OWNER (or role approved for unclaimed) |
| Employee/customer/service management | OWNER / approved roles |

## 7.9 Proposed middleware

```js
// PLANNED — illustrative only
async function requireAuth(req, res, next) {
  if (!req.session?.userId) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  const user = await User.findActiveById(req.session.userId);
  if (!user) {
    req.session.destroy(() => {});
    return res.status(401).json({ error: 'Authentication required' });
  }
  req.user = user;
  next();
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'You do not have permission for this action' });
    }
    next();
  };
}
```

Apply `requireAuth` to the staff routers (not the public catalog/tracking routers), then add `requireRole('OWNER')` or permission checks per route.

## 7.10 Unauthorized handling

- **401:** no session or expired session → frontend clears user state and redirects to `/login`.
- **403:** valid session, insufficient role → show a friendly “not allowed” screen, not a login loop.
- Public tracking must never require a session.
- API errors must not include stack traces, SQL, or password details.
- Log authentication failures and authorization denials with timestamp, IP, and route — never the password.

## 7.11 Decisions still to confirm

1. Username or email as the login identifier?
2. Session cookies or JWT?
3. Can every employee mark payments, or only a cashier role?
4. Can employees view revenue and sales reports?
5. Can employees edit customer contact details?
6. Is cancellation allowed, and who may perform it?
7. Should deactivated employees’ historical orders remain attributed to them?

Record the answers here before writing authentication code. The checklist for this work is in [MVP-CHECKLIST.md](MVP-CHECKLIST.md), Phase 3.
