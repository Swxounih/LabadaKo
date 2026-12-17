/**
 * Order Service v2
 * Business logic for order management with normalized schema
 * Knows the rules, never SQL, never req/res
 */
const Order = require('../models/Order');
const Delivery = require('../models/Delivery');
const { attachOrderDetails } = require('./orderDetails');
const { createDeliveryService } = require('./deliveryService');
const { STATUSES, isValidTransition } = require('../utils/status');
const { badRequest, notFound } = require('../middleware/errorHandler');
const { round2 } = require('../utils/pricing');
const { includesPickup } = require('../utils/delivery');
const { publishOrder } = require('../realtime/orderEvents');

const PAYMENT_METHODS = ['cash', 'ewallet', 'bank_transfer', 'card', 'other'];

/**
 * Create order service
 * @returns {Object} Order service methods
 */
function createOrderService() {
  const deliveryService = createDeliveryService();

  async function withDetails(order) {
    return attachOrderDetails(order);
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
        fulfillmentType = 'dropoff',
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

      if (!serviceId) throw badRequest('Service is required');
      if (!userId) throw badRequest('User ID is required');

      // Validate fulfillment/delivery legs (zone, address, date, slot)
      const prepared = await deliveryService.prepareOrderLegs(input);
      const effectiveFulfillment = prepared.fulfillmentType;
      const pickupFlow = includesPickup(effectiveFulfillment);

      // Pickup orders are weighed at the doorstep (no weight estimate at intake)
      let normalizedWeight = null;
      if (pickupFlow && (weightKg === undefined || weightKg === null || weightKg === '')) {
        normalizedWeight = null;
      } else {
        if (!weightKg || Number(weightKg) <= 0) throw badRequest('Weight must be greater than 0');
        normalizedWeight = Number(weightKg);
      }
      const pendingPrice = normalizedWeight === null;

      // Upfront payment collected at intake (recorded atomically with the order)
      let normalizedInitialPayment = null;
      if (initialPayment) {
        if (pendingPrice) {
          throw badRequest('Upfront payment is not available until the pickup weight is recorded');
        }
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

      const order = await Order.createOrder({
        customerId,
        walkinGivenName: walkinGivenName?.trim() || null,
        walkinMiddleName: walkinMiddleName?.trim() || null,
        walkinSurname: walkinSurname?.trim() || null,
        walkinPhone: normalizedWalkinPhone,
        serviceId,
        userId,
        fulfillmentType: effectiveFulfillment,
        deliveryFee: prepared.deliveryFee,
        deliveries: prepared.legs,
        weightKg: normalizedWeight,
        rush: !!rush,
        addonIds,
        paid: pendingPrice ? false : !!paid,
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
     * Get order by ID (staff view - includes history, addons, deliveries)
     * @param {number} id - Order ID
     * @returns {Promise<Object>} Order with details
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
     * Get order by claim number (public view - includes details; controller whitens)
     * @param {string} claimNo - Claim number
     * @returns {Promise<Object>} Order with details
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

      // Pickup requests have no price until the rider records the actual weight
      if (status === 'washing' && order.weightKg === null) {
        throw badRequest('Record the weight at pickup before starting washing');
      }

      if (status === 'claimed') {
        const openReturn = await Delivery.findOpenReturnLeg(id);
        if (openReturn) {
          throw badRequest('This order is delivered back — mark the return delivery as delivered instead');
        }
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

      if (order.weightKg === null) {
        throw badRequest('Price is pending until the pickup weight is recorded');
      }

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
