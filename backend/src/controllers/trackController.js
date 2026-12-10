/**
 * Track Controller
 * Public customer claim-stub lookup
 * Exposes only what a customer needs (no private info)
 */
const { createOrderService } = require('../services/orderService');
const { SERVICE_RATES } = require('../utils/pricing');

const orderService = createOrderService();

module.exports = {
  /**
   * GET /api/track/:claimNo
   * Public order lookup by claim number
   */
  async lookup(req, res, next) {
    try {
      const claimNo = req.params.claimNo;
      const order = await orderService.getByClaimNo(claimNo);

      // Return only public-safe data
      res.json({
        claimNo: order.claimNo,
        // Only show first name for privacy
        customerName: order.customerName.split(' ')[0],
        serviceType: SERVICE_RATES[order.serviceType]?.label || order.serviceType,
        weightKg: order.weightKg,
        total: order.total,
        paid: order.paid,
        status: order.status,
        createdAt: order.createdAt,
        readyAt: order.readyAt,
        claimedAt: order.claimedAt,
        history: order.history,
      });
    } catch (err) {
      next(err);
    }
  },
};