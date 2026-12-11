# Xendit Setup — GCash / Maya / QRPh (staff-shown QR)

LabadaKo collects e-wallet payments through Xendit Payments API v3. Staff show a QR at
the counter (GCash, Maya, or QRPh — QRPh also works from the MariBank app); the customer
scans and pays; Xendit confirms via webhook and the order flips to **Paid**.

> **MariBank note:** Xendit has no direct MariBank channel. MariBank customers pay by
> scanning the **QRPh** QR inside their app. There is no `MARIBANK` channel code —
> do not try to create one.

Branch: `feat/xendit-ewallet-payment`

---

## Part 1 — One-time Xendit dashboard setup (do this on your behalf in the browser)

### 1. Create the account and finish the business profile
1. Go to <https://dashboard.xendit.co> → sign up (use a real email you control — you will
   need OTP/access to it again).
2. Create a **Philippines** business. Complete the profile prompts (business name
   `LabadaKo`, category, address). For the **demo/defense you only need the TEST
   business**; live activation needs business documents (see "Going live" below).

### 2. Stay in TEST mode for the demo
- At the top of the dashboard you will see a **Test / Live toggle** (switcher near the
  business name). Make sure you are in **Test mode** for everything in this guide.
  Test mode moves **no real money** and never touches real GCash/Maya accounts —
  payments go to Xendit's simulator. This is safe for a deployed demo URL too.
- Test and Live are *separate businesses* in Xendit: keys, webhook URLs, and tokens
  must be configured in each one separately.

### 3. Copy your TEST secret key
1. Dashboard → **Settings → API Keys** (under Developers).
2. Reveal/copy the **Secret key** (starts with `xnd_public_…` / contains `development`).
   This is the value for `XENDIT_SECRET_KEY`. Treat it like a password — backend only,
   never in frontend code, never commit it.

### 4. Activate the payment channels (test business)
1. Dashboard → **Settings → Payment Methods** (wording may appear as
   *Settings → Payments / Payment Channels* depending on dashboard version).
2. Enable: **GCash**, **Maya**, and **QRPh**. In test mode activation is immediate;
   in the live business these may require review — submit early if you plan to go live.
3. If a channel errors in the app with "channel not activated", you missed this step.
   (For reference: GCash/Maya channel codes are `GCASH` / `PAYMAYA`, QR code channel
   is `QRPH`.)

### 5. Configure the Payments webhook + copy its token
1. Dashboard → **Settings → Webhooks** (or *Developers → Webhooks*), then choose the
   **Payments** webhook (not Payouts/Subscriptions).
2. Set the webhook URL depending on where the backend runs:
   - **Deployed demo:** `https://YOUR-DOMAIN/api/webhooks/xendit`
   - **Localhost with tunnel:** `https://YOUR-NGROK-URL/api/webhooks/xendit`
     (see Part 2, option A — and skip this step entirely for option B, the
     no-tunnel simulate/polling demo path).
3. Save, then **copy the webhook callback token** shown for that endpoint — that is
   `XENDIT_WEBHOOK_TOKEN`. LabadaKo verifies every webhook with the
   `x-callback-token` header; wrong/missing token = webhook rejected (401).
4. Send a test event if the dashboard offers one; LabadaKo will answer
   `503` until `XENDIT_WEBHOOK_TOKEN` is set in `.env` (expected before step 6).

---

## Part 2 — Wire it into LabadaKo (local commands)

```powershell
# 1. DB: add payments.channel + payment_attempts (idempotent)
npm run db:migrate:xendit --prefix backend
#    (fresh DBs get it from database/schema_v2.sql via npm run db:init)

# 2. Backend env: copy the two values from Part 1 into backend/.env
#    XENDIT_SECRET_KEY=<test secret key from step 3>
#    XENDIT_MODE=test
#    XENDIT_WEBHOOK_TOKEN=<token from step 5>
#    (backend/.env.example documents every variable)

# 3. Run the app as usual
npm run dev
```

### Demo path A — localhost WITH tunnel (real webhook flow)
```powershell
ngrok http 3000            # backend only; the URL it prints goes in dashboard step 5
```
Restarting ngrok gives a new URL on the free plan — re-paste it in the dashboard
step 5 each time. The customer's phone returning to a `localhost` success URL is
expected/harmless: **the staff POS screen is the source of truth**, not the customer's
phone landing page.

### Demo path B — localhost WITHOUT tunnel (defense-proof)
No dashboard webhook needed. In the QR modal click **“Simulate payment (test)”** —
the backend calls Xendit's test-only simulate endpoint (impossible with a live key)
and reconciles the status by polling. Works on plain localhost with internet access
for the API call only. Note: Xendit's simulate endpoint supports QRPh/VA/OTC only;
for GCash/Maya in test mode, open/scan the redirect URL instead (it lands on
Xendit's mock-connector simulator) and approve there — polling then settles it.

### Demo path C — deployed demo (recommended final)
Deploy the backend at a public HTTPS URL (single instance — sessions are in-memory),
put the **test** key + a generated webhook token in its env, and set the dashboard
webhook URL (step 5) to `https://YOUR-DOMAIN/api/webhooks/xendit`. Panel members get a
real URL, real QR, simulator approval, real webhook → Paid. No real money moves
because the keys are test keys.

---

## Part 3 — Smoke test (5 minutes)

1. Log in as staff → Orders → open any **unpaid** order → **Show payment QR**.
2. As the customer: scan it. *Test mode:* a Xendit simulator page opens (QRPh shows the
   simulator QR/content) — approve with any test details, or press **Simulate payment
   (test)** in the modal (path B).
3. The modal flips to **Payment received**, the drawer shows the payment as
   `ewallet (GCash|Maya|QRPh)` with the Xendit `py-…` reference, and the order's
   balance clears. The claim gate (collect before claimed) now passes.
4. Intake check: New order → Paid upfront → method **GCash / Maya / QRPh — show QR** →
   Create & show QR. Abandoning the QR leaves the order unpaid/on-pickup — correct.

Troubleshooting quick picks:
- “Xendit is not configured” → `XENDIT_SECRET_KEY` missing in `backend/.env`; restart backend.
- “channel is activated” error → dashboard step 4 incomplete (wrong Test/Live business!).
- Modal stuck on *Waiting…* (path A/C) → webhook URL/token mismatch: re-check dashboard
  step 5 and that the backend is reachable at that URL; use **Check status** (polling
  reconciliation) — it settles even if the webhook was missed.
- Everything stuck (path B) → you are probably using a **live** key; simulate is
  test-only by design (`XENDIT_MODE=test` + test secret key).

---

## Going live later (no code changes)
1. In the **Live** business: submit Philippine business documents, verify the account.
2. Activate GCash/Maya/QRPh (step 4) in the live business and wait for review.
3. Copy the **live** secret key + create the live **Payments** webhook
   (`https://YOUR-DOMAIN/api/webhooks/xendit`) and copy its token.
4. Swap `XENDIT_SECRET_KEY`, `XENDIT_WEBHOOK_TOKEN`, set `XENDIT_MODE=live` in the
   deployed `.env`, restart. Fees/settlement are per Xendit dashboard
   (GCash/Maya T+2, QRPh T+1 business days at time of writing) — confirm current
   rates in Dashboard → Fees before charging real customers.
