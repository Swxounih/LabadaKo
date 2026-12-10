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

// PATCH /api/orders/:id/status - Advance order status
router.patch('/:id/status', validateId(), requireJsonObject, orderController.updateStatus);

// PATCH /api/orders/:id/pay - Mark order as paid
router.patch('/:id/pay', validateId(), orderController.pay);

module.exports = router;