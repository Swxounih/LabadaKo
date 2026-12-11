/**
 * Order Service v2
 * Business logic for order management with normalized schema
 * Knows the rules, never SQL, never req/res
 */
const Order = require('../models/Order');
const { STATUSES, isValidTransition } = require('../utils/status');
const { badRequest, notFound } = require('../middleware/errorHandler');
const { round2 } = require('../utils/pricing');

/**
 * Create order service
 * @returns {Object} Order service methods
 */
function createOrderService() {
  /**
   * Attach history and addons to order object
   * @param {Object} order - Order object
   * @returns {Promise<Object>} Order with history and addons
   */
  async function withDetails(order) {
    if (!order) return null;
    const [history, addons, payments] = await Promise.all([
      Order.getOrderStatusHistory(order.id),
      Order.getOrderAddons(order.id),
      Order.getOrderPayments(order.id),
    ]);
    const paidAmount = round2(payments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0));
    return { ...order, history, addons, payments, paidAmount };
  }

  return {
    /**
     * Create a new order
     * @param {Object} input - Order input (v2 format)
     * @returns {Promise<Object>} Created order with history
     */
    async create(input) {
      const {
        customerId = null,
        walkinGivenName = null,
        walkinMiddleName = null,
        walkinSurname = null,
        walkinPhone = null,
        serviceId,
        userId,
        weightKg,
        rush = false,
        addonIds = [],
        paid = false,
        notes = ''
      } = input || {};

      // Validation
      if (!customerId && (!walkinGivenName || !walkinSurname)) {
        throw badRequest('Customer name is required');
      }
      if (!serviceId) throw badRequest('Service is required');
      if (!userId) throw badRequest('User ID is required');
      if (!weightKg || weightKg <= 0) throw badRequest('Weight must be greater than 0');

      const order = await Order.createOrder({
        customerId,
        walkinGivenName,
        walkinMiddleName,
        walkinSurname,
        walkinPhone,
        serviceId,
        userId,
        weightKg: Number(weightKg),
        rush: !!rush,
        addonIds,
        paid: !!paid,
        notes
      });

      return withDetails(order);
    },

    /**
     * List orders with filters
     * @param {Object} filters - Filter options
     * @returns {Promise<Object>} Orders with pagination
     */
    async list(filters = {}) {
      return Order.listOrders(filters);
    },

    /**
     * Get order by ID (staff view - includes history and addons)
     * @param {number} id - Order ID
     * @returns {Promise<Object>} Order with history and addons
     */
    async getById(id) {
      const order = await Order.findById(id);
      if (!order) throw notFound('Order not found');
      return withDetails(order);
    },

    /**
     * Get order by claim number (public view - includes history and addons)
     * @param {string} claimNo - Claim number
     * @returns {Promise<Object>} Order with history and addons
     */
    async getByClaimNo(claimNo) {
      const order = await Order.findByClaimNo(claimNo);
      if (!order) throw notFound('No order found for that claim stub number');
      return withDetails(order);
    },

    /**
     * Advance order status (one step forward only)
     * @param {number} id - Order ID
     * @param {string} status - Target status
     * @param {number} changedBy - User ID making the change
     * @returns {Promise<Object>} Updated order
     */
    async advanceStatus(id, status, changedBy) {
      const order = await Order.findById(id);
      if (!order) throw notFound('Order not found');

      if (!STATUSES.includes(status)) {
        throw badRequest(`Invalid status: ${status}`);
      }

      if (!isValidTransition(order.status, status)) {
        throw badRequest(`Cannot change status from ${order.status} to ${status}`);
      }

      const updatedOrder = await Order.updateStatus(id, status, changedBy);
      return withDetails(updatedOrder);
    },

    /**
     * Record a payment for an order
     * @param {Object} input - Payment input
     * @returns {Promise<Object>} Updated order with payment
     */
    async recordPayment(input) {
      const { orderId, amount, method, reference, receivedBy, notes } = input || {};

      if (!orderId) throw badRequest('Order ID is required');
      if (!amount || amount <= 0) throw badRequest('Amount must be greater than 0');
      if (!method) throw badRequest('Payment method is required');
      if (!receivedBy) throw badRequest('Received by user ID is required');

      const order = await Order.findById(orderId);
      if (!order) throw notFound('Order not found');

      const payment = await Order.recordPayment({ orderId, amount, method, reference, receivedBy, notes });
      const updatedOrder = await Order.findById(orderId);
      return { order: await withDetails(updatedOrder), payment };
    },

    /**
     * Get payments for an order
     * @param {number} id - Order ID
     * @returns {Promise<Array>} Payment history
     */
    async getPayments(id) {
      const order = await Order.findById(id);
      if (!order) throw notFound('Order not found');
      return Order.getOrderPayments(id);
    },

    /**
     * Get dashboard statistics
     * @returns {Promise<Object>} Statistics
     */
    async getStatistics() {
      return Order.getStatistics();
    },
  };
}

module.exports = { createOrderService };