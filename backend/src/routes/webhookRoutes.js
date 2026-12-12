/**
 * Webhook Routes (public — no session auth; verified by callback token)
 */
const express = require('express');
const xenditPaymentController = require('../controllers/xenditPaymentController');

const router = express.Router();

// POST /api/webhooks/xendit - Xendit Payments API webhook
router.post('/xendit', xenditPaymentController.webhook);

module.exports = router;
