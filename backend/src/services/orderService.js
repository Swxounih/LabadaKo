/**
 * Order Service v2
 * Business logic for order management with normalized schema
 * Knows the rules, never SQL, never req/res
 */
const Order = require('../models/Order');
const { STATUSES, isValidTransition } = require('../utils/status');
const { badRequest, notFound } = require('../middleware/errorHandler');
const { round2 } = require('../utils/pricing');
const { publishOrder } = require('../realtime/orderEvents');

const PAYMENT_METHODS = ['cash', 'ewallet', 'bank_transfer', 'card', 'other'];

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
        notes = '',
        initialPayment = null
      } = input || {};

      // Validation
      if (!customerId && (!walkinGivenName?.trim() || !walkinSurname?.trim())) {
        throw badRequest('Customer given name and surname are required');
      }

      // Phone (walk-in path): optional, but must be an 11-digit PH mobile (09…)
      let normalizedWalkinPhone = walkinPhone;
      if (!customerId && walkinPhone) {
        let digits = String(walkinPhone).replace(/\D/g, '');
        if (digits.startsWith('63') && digits.length > 11) digits = `0${digits.slice(2)}`;
        if (!/^09\d{9}$/.test(digits)) {
          throw badRequest('Phone must be an 11-digit mobile number (e.g. 0917 000 0000)');
        }
        normalizedWalkinPhone = digits;
      }

      // Upfront payment collected at intake (recorded atomically with the order)
      let normalizedInitialPayment = null;
      if (initialPayment) {
        const method = initialPayment.method || 'cash';
        if (!PAYMENT_METHODS.includes(method)) {
          throw badRequest(`Invalid payment method: ${method}`);
        }
        const tenderedAmount = round2(Number(initialPayment.tenderedAmount));
        if (!Number.isFinite(tenderedAmount) || tenderedAmount <= 0) {
          throw badRequest('Amount received must be greater than 0');
        }
        const reference = String(initialPayment.reference || '').trim() || null;
        if (method !== 'cash' && !reference) {
          throw badRequest('Payment reference is required for non-cash payments');
        }
        normalizedInitialPayment = { tenderedAmount, method, reference };
      }
      if (!serviceId) throw badRequest('Service is required');
      if (!userId) throw badRequest('User ID is required');
      if (!weightKg || weightKg <= 0) throw badRequest('Weight must be greater than 0');

      const order = await Order.createOrder({
        customerId,
        walkinGivenName: walkinGivenName?.trim() || null,
        walkinMiddleName: walkinMiddleName?.trim() || null,
        walkinSurname: walkinSurname?.trim() || null,
        walkinPhone: normalizedWalkinPhone,
        serviceId,
        userId,
        weightKg: Number(weightKg),
        rush: !!rush,
        addonIds,
        paid: !!paid,
        notes,
        initialPayment: normalizedInitialPayment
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
     * Detailed order by ID (history/addons/payments/paidAmount attached).
     * Used by the Xendit webhook/polling path to publish SSE updates.
     */
    async getDetailedById(id) {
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

      // Pay-before-release: an order can only be claimed once fully paid.
      // Coverage comes from recorded payments; the legacy paid flag is
      // grandfathered for orders flagged before payments were recorded.
      if (status === 'claimed' && !order.paid) {
        const payments = await Order.getOrderPayments(id);
        const paidAmount = payments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
        if (paidAmount < Number(order.total) - 0.005) {
          throw badRequest('Collect the full payment before claiming this order');
        }
      }

      const updatedOrder = await Order.updateStatus(id, status, changedBy);
      const detailed = await withDetails(updatedOrder);
      publishOrder(detailed);
      return detailed;
    },

    /**
     * Record a payment for an order
     * @param {Object} input - Payment input
     * @returns {Promise<Object>} Updated order with payment
     */
    async recordPayment(input) {
      const { orderId, amount, method, tenderedAmount, reference, receivedBy, notes } = input || {};

      if (!orderId) throw badRequest('Order ID is required');
      const appliedAmount = round2(Number(amount));
      if (!Number.isFinite(appliedAmount) || appliedAmount <= 0) {
        throw badRequest('Amount must be greater than 0');
      }
      if (!PAYMENT_METHODS.includes(method)) {
        throw badRequest('A valid payment method is required');
      }
      if (!receivedBy) throw badRequest('Received by user ID is required');
      if (method !== 'cash' && !String(reference || '').trim()) {
        throw badRequest('Payment reference is required for non-cash payments');
      }

      const order = await Order.findById(orderId);
      if (!order) throw notFound('Order not found');

      const existingPayments = await Order.getOrderPayments(orderId);
      const paidSoFar = existingPayments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
      const remaining = round2(Number(order.total) - paidSoFar);
      if (appliedAmount > remaining) {
        throw badRequest('Payment exceeds the remaining balance');
      }
      if (appliedAmount < remaining) {
        throw badRequest('Payment must settle the remaining balance in full (no partial payments)');
      }

      // Cash tendered must cover the applied amount; non-cash is exact by definition
      let tendered = appliedAmount;
      if (method === 'cash' && tenderedAmount !== undefined && tenderedAmount !== null && tenderedAmount !== '') {
        tendered = round2(Number(tenderedAmount));
        if (!Number.isFinite(tendered) || tendered < appliedAmount) {
          throw badRequest('Amount received must be at least the payment amount');
        }
      }

      const payment = await Order.recordPayment({
        orderId,
        amount: appliedAmount,
        tenderedAmount: tendered,
        method,
        reference: String(reference || '').trim() || null,
        receivedBy,
        notes,
      });
      const updatedOrder = await Order.findById(orderId);
      const detailed = await withDetails(updatedOrder);
      publishOrder(detailed);
      return { order: detailed, payment };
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