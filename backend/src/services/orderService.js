/**
 * Order Service
 * Business logic for order management
 * Knows the rules, never SQL, never req/res
 */
const Order = require('../models/Order');
const StatusHistory = require('../models/StatusHistory');
const { STATUSES, nextStatus, isValidTransition } = require('../utils/status');
const { badRequest, notFound } = require('../middleware/errorHandler');

/**
 * Create order service with injected dependencies
 * @param {Object} deps - Dependencies
 * @returns {Object} Order service methods
 */
function createOrderService({ orderRepo = Order, historyRepo = StatusHistory } = {}) {
  /**
   * Attach history to order object
   * @param {Object} order - Order object
   * @returns {Promise<Object>} Order with history
   */
  async function withHistory(order) {
    if (!order) return null;
    const history = await historyRepo.listByOrder(order.id);
    return { ...order, history };
  }

  return {
    /**
     * Create a new order
     * @param {Object} input - Order input
     * @returns {Promise<Object>} Created order with history
     */
    async create(input) {
      const {
        customerName,
        phone = '',
        serviceType,
        weightKg,
        rush = false,
        addons = [],
        paid = false,
        notes = ''
      } = input || {};

      // Validation
      if (!customerName || !String(customerName).trim()) {
        throw badRequest('Customer name is required');
      }

      const order = await orderRepo.createOrder({
        customerName: String(customerName).trim(),
        phone,
        serviceType,
        weightKg: Number(weightKg),
        rush: !!rush,
        addons,
        paid: !!paid,
        notes
      });

      return withHistory(order);
    },

    /**
     * List orders with filters
     * @param {Object} filters - Filter options
     * @returns {Promise<Object>} Orders with pagination
     */
    async list(filters = {}) {
      return orderRepo.listOrders(filters);
    },

    /**
     * Get order by ID (staff view - includes history)
     * @param {number} id - Order ID
     * @returns {Promise<Object>} Order with history
     */
    async getById(id) {
      const order = await orderRepo.findById(id);
      if (!order) throw notFound('Order not found');
      return withHistory(order);
    },

    /**
     * Get order by claim number (public view - includes history)
     * @param {string} claimNo - Claim number
     * @returns {Promise<Object>} Order with history
     */
    async getByClaimNo(claimNo) {
      const order = await orderRepo.findByClaimNo(claimNo);
      if (!order) throw notFound('No order found for that claim stub number');
      return withHistory(order);
    },

    /**
     * Advance order status (one step forward only)
     * @param {number} id - Order ID
     * @param {string} status - Target status
     * @returns {Promise<Object>} Updated order
     */
    async advanceStatus(id, status) {
      const order = await orderRepo.findById(id);
      if (!order) throw notFound('Order not found');

      if (!STATUSES.includes(status)) {
        throw badRequest(`Invalid status: ${status}`);
      }

      if (!isValidTransition(order.status, status)) {
        throw badRequest(`Cannot change status from ${order.status} to ${status}`);
      }

      const updatedOrder = await orderRepo.updateStatus(id, status);
      return withHistory(updatedOrder);
    },

    /**
     * Mark order as paid
     * @param {number} id - Order ID
     * @returns {Promise<Object>} Updated order
     */
    async markPaid(id) {
      const order = await orderRepo.findById(id);
      if (!order) throw notFound('Order not found');

      const updatedOrder = await orderRepo.markPaid(id);
      return withHistory(updatedOrder);
    },

    /**
     * Get dashboard statistics
     * @returns {Promise<Object>} Statistics
     */
    async getStatistics() {
      return orderRepo.getStatistics();
    },
  };
}

module.exports = { createOrderService };