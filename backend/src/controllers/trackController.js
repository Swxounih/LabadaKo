/**
 * Track Controller v2
 * Public customer claim-stub lookup
 * Exposes only what a customer needs (no private info)
 */
const { createOrderService } = require('../services/orderService');
const { streamOrderEvents } = require('../realtime/orderEvents');

const orderService = createOrderService();

/** Public-safe status payload (shared by lookup snapshot and SSE events). */
function toPublicStatus(order) {
  return {
    claimNo: order.claimNo,
    // Only show first name for privacy
    customerName: order.customer?.fullName?.split(' ')[0] || 'Customer',
    serviceType: order.service?.name || order.service?.code || 'Service',
    weightKg: order.weightKg,
    total: order.total,
    paid: order.paid,
    status: order.status,
    createdAt: order.createdAt,
    readyAt: order.readyAt,
    claimedAt: order.claimedAt,
  };
}

module.exports = {
  /**
   * GET /api/track/:claimNo
   * Public order lookup by claim number
   */
  async lookup(req, res, next) {
    try {
      const claimNo = req.params.claimNo;
      const order = await orderService.getByClaimNo(claimNo);

      res.json({
        ...toPublicStatus(order),
        // Public history: status + timestamp only (no staff changedBy leak)
        history: (order.history || []).map((entry) => ({
          status: entry.status,
          changedAt: entry.changedAt,
        })),
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * GET /api/track/:claimNo/events (SSE)
   * Stream live public status updates for one order.
   */
  async streamStatus(req, res, next) {
    try {
      const order = await orderService.getByClaimNo(req.params.claimNo);
      streamOrderEvents(req, res, order.id, order, toPublicStatus);
    } catch (err) {
      next(err);
    }
  },
};
