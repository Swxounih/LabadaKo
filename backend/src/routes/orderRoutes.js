/**
 * Order Routes
 * Staff order management endpoints
 */
const express = require('express');
const orderController = require('../controllers/orderController');
const xenditPaymentController = require('../controllers/xenditPaymentController');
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

// POST /api/orders/:id/weigh - Record pickup weight (pending-price pickup orders)
router.post('/:id/weigh', validateId(), requireJsonObject, orderController.weigh);

// POST /api/orders/:id/payments - Record a payment
router.post('/:id/payments', validateId(), requireJsonObject, orderController.recordPayment);

// GET /api/orders/:id/payments - Get payment history
router.get('/:id/payments', validateId(), orderController.getPayments);

// Xendit QR payments (staff-shown QR: GCash / Maya / QRPh)
// POST /api/orders/:id/payment-requests - Create/reuse a payment request
router.post('/:id/payment-requests', validateId(), requireJsonObject, xenditPaymentController.create);

// GET /api/orders/:id/payment-requests/latest - Latest attempt (reconciled)
router.get('/:id/payment-requests/latest', validateId(), xenditPaymentController.latest);

// GET /api/orders/:id/payment-requests/:attemptId - Attempt status (reconciled poll)
router.get('/:id/payment-requests/:attemptId', validateId(), validateId('attemptId'), xenditPaymentController.status);

// POST /api/orders/:id/payment-requests/:attemptId/refresh - Force reconcile
router.post('/:id/payment-requests/:attemptId/refresh', validateId(), validateId('attemptId'), xenditPaymentController.refresh);

// POST /api/orders/:id/payment-requests/:attemptId/cancel - Cancel pending attempt
router.post('/:id/payment-requests/:attemptId/cancel', validateId(), validateId('attemptId'), xenditPaymentController.cancel);

// POST /api/orders/:id/payment-requests/:attemptId/simulate - Test-mode simulate success
router.post('/:id/payment-requests/:attemptId/simulate', validateId(), validateId('attemptId'), xenditPaymentController.simulate);

// PATCH /api/orders/:id/pay - Mark order as paid (legacy)
router.patch('/:id/pay', validateId(), orderController.pay);

module.exports = router;