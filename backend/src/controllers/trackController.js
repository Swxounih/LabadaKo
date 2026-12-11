/**
 * Track Controller v2
 * Public customer claim-stub lookup
 * Exposes only what a customer needs (no private info)
 */
const { createOrderService } = require('../services/orderService');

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
      const customerFirstName = order.customer?.fullName?.split(' ')[0] || 'Customer';
      const serviceLabel = order.service?.name || order.service?.code || 'Service';

      res.json({
        claimNo: order.claimNo,
        // Only show first name for privacy
        customerName: customerFirstName,
        serviceType: serviceLabel,
        weightKg: order.weightKg,
        total: order.total,
        paid: order.paid,
        status: order.status,
        createdAt: order.createdAt,
        readyAt: order.readyAt,
        claimedAt: order.claimedAt,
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
};