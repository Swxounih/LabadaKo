/**
 * Order Controller
 * Handles order management endpoints
 */
const { createOrderService } = require('../services/orderService');

const orderService = createOrderService();

module.exports = {
  /**
   * GET /api/orders
   * List orders with optional search and status filter
   * Query params: q (search), status, page, limit
   */
  async list(req, res, next) {
    try {
      const { status, q, service, paid, rush, sort, page, limit } = req.query;
      const result = await orderService.list({
        status,
        q,
        service,
        paid,
        rush,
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
   * Get order detail with status history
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
   * PATCH /api/orders/:id/status
   * Advance order status (one step forward)
   */
  async updateStatus(req, res, next) {
    try {
      const id = req.params.idNum;
      const { status } = req.body;

      if (!status) {
        return next({ message: 'Status is required', statusCode: 400 });
      }

      const order = await orderService.advanceStatus(id, status);
      res.json(order);
    } catch (err) {
      next(err);
    }
  },

  /**
   * PATCH /api/orders/:id/pay
   * Mark order as paid
   */
  async pay(req, res, next) {
    try {
      const id = req.params.idNum;
      const order = await orderService.markPaid(id);
      res.json(order);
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
};