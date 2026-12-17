/**
 * Order Controller v2
 * Handles order management endpoints with normalized schema
 */
const { createOrderService } = require('../services/orderService');
const { createDeliveryService } = require('../services/deliveryService');
const { streamOrderEvents } = require('../realtime/orderEvents');

const orderService = createOrderService();
const deliveryService = createDeliveryService();

module.exports = {
  /**
   * GET /api/orders
   * List orders with optional search and status filter
   * Query params: q (search), status ('active' | 'all' | a status), serviceId,
   * customerId, paid, rush, userId, from/to (YYYY-MM-DD, inclusive, on created_at),
   * sort (priority | newest | oldest | waiting), page, limit
   */
  async list(req, res, next) {
    try {
      const { status, q, serviceId, customerId, paid, rush, userId, from, to, sort, page, limit } = req.query;
      const result = await orderService.list({
        status,
        q,
        serviceId: serviceId ? parseInt(serviceId, 10) : undefined,
        customerId: customerId ? parseInt(customerId, 10) : undefined,
        paid,
        rush,
        userId: userId ? parseInt(userId, 10) : undefined,
        from,
        to,
        sort: sort || 'newest',
        page: page ? parseInt(page, 10) : 1,
        limit: limit ? parseInt(limit, 10) : 50,
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  /**
   * POST /api/orders
   * Create a new order
   * Body: customerId, walkinGivenName, walkinMiddleName, walkinSurname, walkinPhone,
   *       serviceId, userId, weightKg, rush, addonIds[], paid, notes,
   *       initialPayment { tenderedAmount, method, reference } (optional upfront payment)
   */
  async create(req, res, next) {
    try {
      const order = await orderService.create(req.body);
      res.status(201).json(order);
    } catch (err) {
      next(err);
    }
  },

  /**
   * GET /api/orders/:id
   * Get order detail with status history and addons
   */
  async detail(req, res, next) {
    try {
      const id = req.params.idNum;
      const order = await orderService.getById(id);
      res.json(order);
    } catch (err) {
      next(err);
    }
  },

  /**
   * GET /api/orders/:id/events (SSE)
   * Stream live status/payment updates for one order to a signed-in client.
   */
  async streamStatus(req, res, next) {
    try {
      const id = req.params.idNum;
      const order = await orderService.getById(id);
      streamOrderEvents(req, res, order.id, order);
    } catch (err) {
      next(err);
    }
  },

  /**
   * PATCH /api/orders/:id/status
   * Advance order status (one step forward)
   * Body: status, changedBy (userId)
   */
  async updateStatus(req, res, next) {
    try {
      const id = req.params.idNum;
      const { status, changedBy } = req.body;

      if (!status) {
        return next({ message: 'Status is required', statusCode: 400 });
      }
      if (!changedBy) {
        return next({ message: 'changedBy (userId) is required', statusCode: 400 });
      }

      const order = await orderService.advanceStatus(id, status, changedBy);
      res.json(order);
    } catch (err) {
      next(err);
    }
  },

  /**
   * POST /api/orders/:id/payments
   * Record a payment for an order
   * Body: amount, method, tenderedAmount (cash handed over), reference, notes
   * receivedBy is taken from the session user, not the body.
   */
  async recordPayment(req, res, next) {
    try {
      const orderId = req.params.idNum;
      const { amount, method, tenderedAmount, reference, notes } = req.body;
      const receivedBy = req.user?.id || req.body.receivedBy;

      if (!amount || amount <= 0) {
        return next({ message: 'Amount must be greater than 0', statusCode: 400 });
      }
      if (!method) {
        return next({ message: 'Payment method is required', statusCode: 400 });
      }
      if (!receivedBy) {
        return next({ message: 'receivedBy (userId) is required', statusCode: 400 });
      }

      const result = await orderService.recordPayment({
        orderId,
        amount,
        method,
        tenderedAmount,
        reference,
        receivedBy,
        notes,
      });
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  },

  /**
   * POST /api/orders/:id/weigh
   * Record the rider's actual pickup weight and compute the pending price
   * Body: weightKg
   */
  async weigh(req, res, next) {
    try {
      const id = req.params.idNum;
      const { weightKg } = req.body || {};
      if (weightKg === undefined || weightKg === null || weightKg === '') {
        return next({ message: 'Weight (kg) is required', statusCode: 400 });
      }
      const order = await deliveryService.weighOrder(id, weightKg, req.user?.id || null);
      res.json(order);
    } catch (err) {
      next(err);
    }
  },

  /**
   * GET /api/orders/:id/payments
   * Get payment history for an order
   */
  async getPayments(req, res, next) {
    try {
      const id = req.params.idNum;
      const payments = await orderService.getPayments(id);
      res.json(payments);
    } catch (err) {
      next(err);
    }
  },

  /**
   * GET /api/orders/stats
   * Get dashboard statistics
   */
  async stats(req, res, next) {
    try {
      const statistics = await orderService.getStatistics();
      res.json(statistics);
    } catch (err) {
      next(err);
    }
  },

  /**
   * PATCH /api/orders/:id/mark-paid (legacy - use payments endpoint)
   * Mark order as paid (for backward compatibility)
   */
  async pay(req, res, next) {
    try {
      const id = req.params.idNum;
      // Legacy: just mark as paid without payment record
      const order = await orderService.markPaid(id);
      res.json(order);
    } catch (err) {
      next(err);
    }
  },
};