/**
 * Xendit Payment Service
 * Staff-shown QR payments (GCash / Maya / QRPh) for both intake-upfront and
 * pickup-balance collection. Amount is always derived server-side from the
 * order's remaining balance — never from client input.
 *
 * Settlement sources, in order of authority:
 *  1. Xendit webhook (payment.capture) — primary.
 *  2. Reconciliation poll (GET payment request) — used by the QR modal's
 *     status polling, so a missed/delayed webhook (e.g. localhost demo
 *     without a tunnel) still settles. Both paths funnel into the same
 *     idempotent settleAttempt(), so duplicates are safe.
 */
const crypto = require('crypto');
const Order = require('../models/Order');
const PaymentAttempt = require('../models/PaymentAttempt');
const { createOrderService } = require('./orderService');
const {
  createXenditClient,
  normalizeChannel,
  channelLabel,
  channelInputForCode,
  mapPaymentRequestStatus,
  mapWebhookEvent,
} = require('./xenditClient');
const { round2 } = require('../utils/pricing');
const { badRequest, notFound, forbidden } = require('../middleware/errorHandler');
const { publishOrder } = require('../realtime/orderEvents');

const ATTEMPT_TTL_MS = 15 * 60 * 1000; // GCash/Maya requests expire in 0.25h per Xendit.

function frontendUrl() {
  return String(process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/+$/, '');
}

function createXenditPaymentService(deps = {}) {
  const orderModel = deps.orderModel || Order;
  const attemptModel = deps.attemptModel || PaymentAttempt;
  const xendit = deps.xendit || createXenditClient();
  const publish = deps.publish || publishOrder;
  const getDetailedOrder =
    deps.getDetailedOrder ||
    (async (orderId) => createOrderService().getDetailedById(orderId));

  async function publishDetailed(orderId) {
    try {
      const detailed = await getDetailedOrder(orderId);
      publish(detailed);
    } catch (err) {
      // Settlement already committed; a failed SSE publish must not fail
      // the webhook (Xendit would retry forever) — the drawer's next
      // refetch/poll picks the payment up anyway.
      console.error(`[xendit] failed to publish order ${orderId} update:`, err.message);
    }
  }

  function view(attempt, extra = {}) {
    if (!attempt) return null;
    return {
      ...attempt,
      provider: 'xendit',
      channel: channelInputForCode(attempt.channelCode),
      channelLabel: channelLabel(attempt.channelCode),
      testMode: xendit.isTestMode(),
      ...extra,
    };
  }

  async function remainingBalance(order) {
    const payments = await orderModel.getOrderPayments(order.id);
    const paidSoFar = round2(payments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0));
    return { paidSoFar, remaining: round2(Number(order.total) - paidSoFar) };
  }

  async function loadAttemptForOrder(orderId, attemptId) {
    let attempt;
    if (attemptId) {
      attempt = await attemptModel.findById(attemptId);
      if (!attempt || Number(attempt.orderId) !== Number(orderId)) {
        throw notFound('Payment attempt not found for this order');
      }
    } else {
      attempt = await attemptModel.findLatestByOrderId(orderId);
      if (!attempt) throw notFound('No Xendit payment attempt for this order yet');
    }
    return attempt;
  }

  async function cancelAttemptInternal(attempt) {
    if (attempt.providerPaymentRequestId && xendit.isConfigured()) {
      try {
        await xendit.cancelPaymentRequest(attempt.providerPaymentRequestId);
      } catch (err) {
        console.error(`[xendit] cancel of ${attempt.providerPaymentRequestId} failed (continuing locally):`, err.message);
      }
    }
    await attemptModel.markTerminal(attempt.id, { status: 'cancelled', failureCode: 'cancelled_by_staff' });
  }

  /**
   * Poll Xendit for a pending attempt and settle/expire it locally.
   * Returns the (possibly updated) attempt view.
   */
  async function reconcile(attempt) {
    if (!attempt || attempt.status !== 'pending') return attempt;
    if (!attempt.providerPaymentRequestId || !xendit.isConfigured()) return attempt;

    const response = await xendit.getPaymentRequest(attempt.providerPaymentRequestId);
    const mapped = mapPaymentRequestStatus(response);

    if (mapped.status === 'succeeded') {
      const remoteAmount = response?.request_amount;
      if (remoteAmount !== undefined && remoteAmount !== null &&
          Math.abs(Number(remoteAmount) - Number(attempt.amount)) > 0.005) {
        console.error(
          `[xendit] amount mismatch on reconcile for attempt ${attempt.id}: ` +
          `remote ${remoteAmount} vs local ${attempt.amount} — not settling`
        );
        return attempt;
      }
      const result = await attemptModel.settleAttempt(attempt.id, { providerPaymentId: mapped.paymentId });
      if (!result.alreadySettled && !result.alreadyTerminal) {
        await publishDetailed(attempt.orderId);
      }
      return (await attemptModel.findById(attempt.id)) || result.attempt;
    }

    if (mapped.status === 'failed' || mapped.status === 'expired' || mapped.status === 'cancelled') {
      await attemptModel.markTerminal(attempt.id, {
        status: mapped.status,
        failureCode: mapped.failureCode,
        providerPaymentId: mapped.paymentId,
      });
      return attemptModel.findById(attempt.id);
    }

    // Still pending remotely — expire locally once our window has passed.
    if (attempt.expiresAt && new Date(attempt.expiresAt).getTime() < Date.now()) {
      await attemptModel.markTerminal(attempt.id, { status: 'expired', failureCode: 'expired' });
      return attemptModel.findById(attempt.id);
    }
    return attempt;
  }

  return {
    /**
     * Create (or reuse) a pending Xendit payment request for an order.
     * channel: 'QRPH' | 'GCASH' | 'MAYA' (PAYMAYA also accepted).
     * replacePending: cancel any pending attempt first (channel switch in UI).
     */
    async createPaymentRequest({ orderId, channel, initiatedBy, replacePending = false }) {
      const channelCode = normalizeChannel(channel);
      if (!initiatedBy || !(Number(initiatedBy) > 0)) {
        throw badRequest('A signed-in staff user is required to start a payment');
      }

      const order = await orderModel.findById(orderId);
      if (!order) throw notFound('Order not found');
      if (order.weightKg === null) {
        throw badRequest('Price is pending until the pickup weight is recorded');
      }

      const { remaining } = await remainingBalance(order);
      if (order.paid || remaining <= 0.005) {
        throw badRequest('This order is already fully paid');
      }

      let pending = await attemptModel.findPendingByOrderId(orderId);
      if (pending && replacePending) {
        await cancelAttemptInternal(pending);
        pending = null;
      }
      if (pending) {
        const notYetExpired = !pending.expiresAt || new Date(pending.expiresAt).getTime() > Date.now();
        if (notYetExpired && pending.qrPayload) {
          return view(pending, { reused: true, claimNo: order.claimNo });
        }
        await attemptModel.markTerminal(pending.id, { status: 'expired', failureCode: 'expired' });
      }

      if (!xendit.isConfigured()) {
        throw badRequest('Xendit is not configured on the server. Set XENDIT_SECRET_KEY in backend/.env (see docs/XENDIT-SETUP.md).');
      }

      const referenceId = `labadako_${order.id}_${crypto.randomUUID().replace(/-/g, '')}`;
      const expiresAt = new Date(Date.now() + ATTEMPT_TTL_MS);

      const attempt = await attemptModel.createAttempt({
        orderId: order.id,
        channelCode,
        referenceId,
        amount: remaining,
        initiatedBy,
        expiresAt,
      });

      let created;
      try {
        created = await xendit.createPaymentRequest({
          referenceId,
          amount: remaining,
          channelCode,
          claimNo: order.claimNo,
          orderId: order.id,
          successReturnUrl: `${frontendUrl()}/payment-result?orderId=${order.id}&status=success`,
          failureReturnUrl: `${frontendUrl()}/payment-result?orderId=${order.id}&status=failed`,
        });
      } catch (err) {
        await attemptModel.markTerminal(attempt.id, {
          status: 'failed',
          failureCode: 'xendit_create_failed',
        });
        throw err;
      }

      const updated = await attemptModel.updateProviderInfo(attempt.id, {
        providerPaymentRequestId: created.paymentRequestId,
        qrPayload: created.action.value,
        qrActionType: created.action.type,
      });
      return view(updated || attempt, { reused: false, claimNo: order.claimNo });
    },

    /**
     * Current attempt status for the QR modal. Reconciles against Xendit
     * when pending, so this doubles as the polling/refresh endpoint.
     */
    async getPaymentStatus({ orderId, attemptId }) {
      const attempt = await loadAttemptForOrder(orderId, attemptId);
      const current = await reconcile(attempt);
      return view(current);
    },

    /** Cancel a pending attempt (staff closed/regenerated the QR). */
    async cancelPayment({ orderId, attemptId }) {
      const attempt = await loadAttemptForOrder(orderId, attemptId);
      if (attempt.status !== 'pending') return view(attempt);
      await cancelAttemptInternal(attempt);
      return view(await attemptModel.findById(attempt.id));
    },

    /**
     * Test-mode only: ask Xendit to simulate a successful payment for this
     * request, then reconcile. This is the localhost-demo path when no
     * webhook tunnel is running. Gated on test keys — never available live.
     */
    async simulatePayment({ orderId, attemptId }) {
      if (!xendit.isTestMode()) {
        throw forbidden('Simulate is only available with Xendit test keys (XENDIT_MODE=test).');
      }
      const attempt = await loadAttemptForOrder(orderId, attemptId);
      if (attempt.status !== 'pending') {
        throw badRequest(`Cannot simulate a payment for an attempt in status '${attempt.status}'`);
      }
      if (!attempt.providerPaymentRequestId) {
        throw badRequest('This attempt has no Xendit payment request to simulate yet');
      }
      // Xendit's simulate endpoint only supports VA/OTC/QR payment requests.
      // GCash/Maya (redirect channels) are approved via their redirect URL
      // (the Xendit mock connector in test mode), then settled by webhook/poll.
      if (attempt.channelCode !== 'QRPH') {
        throw badRequest('Simulate is only supported for QRPh payment requests in test mode. For GCash/Maya, open the payment redirect to approve in the simulator.');
      }
      await xendit.simulatePaymentRequest(attempt.providerPaymentRequestId, attempt.amount);
      const current = await reconcile(attempt);
      // Simulation settles asynchronously on Xendit's side; if the immediate
      // reconcile still shows pending, the modal's polling will catch it.
      return view(current);
    },

    /**
     * Handle a verified Xendit Payments webhook. Returns a small result
     * object for logging/ack; settlement itself is idempotent.
     */
    async handleWebhook(payload) {
      const mapped = mapWebhookEvent(payload);
      if (mapped.kind === 'pending' && mapped.event === 'payment.authorization') {
        return { ignored: true, reason: 'authorization' };
      }

      let attempt = null;
      if (mapped.referenceId) attempt = await attemptModel.findByReferenceId(mapped.referenceId);
      if (!attempt && mapped.paymentRequestId) {
        attempt = await attemptModel.findByPaymentRequestId(mapped.paymentRequestId);
      }
      if (!attempt) {
        console.warn(`[xendit] webhook for unknown attempt (ref=${mapped.referenceId}, pr=${mapped.paymentRequestId}) — ignoring`);
        return { ignored: true, reason: 'unknown_attempt' };
      }

      if (mapped.amount !== null && Math.abs(mapped.amount - Number(attempt.amount)) > 0.005) {
        console.error(
          `[xendit] amount mismatch on webhook for attempt ${attempt.id}: ` +
          `remote ${mapped.amount} vs local ${attempt.amount} — not settling`
        );
        return { ignored: false, mismatch: true, attemptId: attempt.id };
      }
      if (mapped.currency && mapped.currency !== 'PHP') {
        console.error(`[xendit] currency mismatch on webhook for attempt ${attempt.id}: ${mapped.currency} — not settling`);
        return { ignored: false, mismatch: true, attemptId: attempt.id };
      }

      if (mapped.kind === 'succeeded') {
        const result = await attemptModel.settleAttempt(attempt.id, { providerPaymentId: mapped.paymentId });
        if (!result.alreadySettled && !result.alreadyTerminal) {
          await publishDetailed(attempt.orderId);
        }
        return { settled: true, alreadySettled: result.alreadySettled, alreadyTerminal: result.alreadyTerminal, attemptId: attempt.id };
      }

      if (mapped.kind === 'failed' || mapped.kind === 'expired' || mapped.kind === 'cancelled') {
        await attemptModel.markTerminal(attempt.id, {
          status: mapped.kind,
          failureCode: mapped.failureCode,
          providerPaymentId: mapped.paymentId,
        });
        return { failed: true, status: mapped.kind, attemptId: attempt.id };
      }

      return { ignored: true, reason: 'pending_event', attemptId: attempt.id };
    },
  };
}

module.exports = {
  createXenditPaymentService,
  ATTEMPT_TTL_MS,
};
