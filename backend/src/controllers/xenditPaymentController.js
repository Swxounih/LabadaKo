/**
 * Xendit Payment Controller
 * Staff QR payments (authenticated) + Xendit webhook (public, token-verified).
 * initiatedBy always comes from the session user, never the request body.
 */
const { createXenditPaymentService } = require('../services/xenditPaymentService');
const { createXenditClient } = require('../services/xenditClient');

const xenditPaymentService = createXenditPaymentService();
const xenditClient = createXenditClient();

module.exports = {
  /**
   * POST /api/orders/:id/payment-requests
   * Body: { channel: 'QRPH'|'GCASH'|'MAYA', replacePending?: boolean }
   * Returns the attempt incl. qrPayload to render as the staff-shown QR.
   */
  async create(req, res, next) {
    try {
      const orderId = req.params.idNum;
      const { channel, replacePending } = req.body || {};
      const attempt = await xenditPaymentService.createPaymentRequest({
        orderId,
        channel,
        initiatedBy: req.user?.id,
        replacePending: Boolean(replacePending),
      });
      res.status(attempt.reused ? 200 : 201).json(attempt);
    } catch (err) {
      next(err);
    }
  },

  /** GET /api/orders/:id/payment-requests/latest — latest attempt (reconciled). */
  async latest(req, res, next) {
    try {
      const attempt = await xenditPaymentService.getPaymentStatus({ orderId: req.params.idNum });
      res.json(attempt);
    } catch (err) {
      next(err);
    }
  },

  /** GET /api/orders/:id/payment-requests/:attemptId — attempt status (reconciled). */
  async status(req, res, next) {
    try {
      const attempt = await xenditPaymentService.getPaymentStatus({
        orderId: req.params.idNum,
        attemptId: req.params.attemptIdNum,
      });
      res.json(attempt);
    } catch (err) {
      next(err);
    }
  },

  /** POST /api/orders/:id/payment-requests/:attemptId/refresh — same reconcile as status. */
  async refresh(req, res, next) {
    try {
      const attempt = await xenditPaymentService.getPaymentStatus({
        orderId: req.params.idNum,
        attemptId: req.params.attemptIdNum,
      });
      res.json(attempt);
    } catch (err) {
      next(err);
    }
  },

  /** POST /api/orders/:id/payment-requests/:attemptId/cancel */
  async cancel(req, res, next) {
    try {
      const attempt = await xenditPaymentService.cancelPayment({
        orderId: req.params.idNum,
        attemptId: req.params.attemptIdNum,
      });
      res.json(attempt);
    } catch (err) {
      next(err);
    }
  },

  /** POST /api/orders/:id/payment-requests/:attemptId/simulate (test keys only) */
  async simulate(req, res, next) {
    try {
      const attempt = await xenditPaymentService.simulatePayment({
        orderId: req.params.idNum,
        attemptId: req.params.attemptIdNum,
      });
      res.json(attempt);
    } catch (err) {
      next(err);
    }
  },

  /**
   * POST /api/webhooks/xendit (public)
   * Xendit sends the callback token in the `x-callback-token` header.
   * Always ack unknown attempts (200) so other Xendit products sharing the
   * URL don't retry-loop; DB failures bubble up as 500 so Xendit retries
   * settlement.
   */
  async webhook(req, res, next) {
    try {
      if (!xenditClient.isWebhookConfigured()) {
        return res.status(503).json({ error: 'Xendit webhook token is not configured (XENDIT_WEBHOOK_TOKEN)' });
      }
      if (!xenditClient.verifyWebhook(req.get('x-callback-token'))) {
        return res.status(401).json({ error: 'Invalid webhook token' });
      }
      const result = await xenditPaymentService.handleWebhook(req.body || {});
      res.json({ received: true, ...result });
    } catch (err) {
      next(err);
    }
  },
};
