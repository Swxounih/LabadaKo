/**
 * Order Routes
 * Staff order management endpoints
 */
const express = require('express');
const orderController = require('../controllers/orderController');
const { requireJsonObject, validateId, validateOrderFilters } = require('../middleware/validate');

const router = express.Router();

// Apply order filters validation to all routes
router.use(validateOrderFilters);

// GET /api/orders - List orders
router.get('/', orderController.list);

// POST /api/orders - Create new order
router.post('/', requireJsonObject, orderController.create);

// GET /api/orders/stats - Dashboard statistics
router.get('/stats', orderController.stats);

// GET /api/orders/:id - Get order detail
router.get('/:id', validateId(), orderController.detail);

// GET /api/orders/:id/events - Live status/payment updates (SSE)
router.get('/:id/events', validateId(), orderController.streamStatus);

// PATCH /api/orders/:id/status - Advance order status
router.patch('/:id/status', validateId(), requireJsonObject, orderController.updateStatus);

// POST /api/orders/:id/payments - Record a payment
router.post('/:id/payments', validateId(), requireJsonObject, orderController.recordPayment);

// GET /api/orders/:id/payments - Get payment history
router.get('/:id/payments', validateId(), orderController.getPayments);

// PATCH /api/orders/:id/pay - Mark order as paid (legacy)
router.patch('/:id/pay', validateId(), orderController.pay);

module.exports = router;