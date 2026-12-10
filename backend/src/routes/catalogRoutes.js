/**
 * Catalog Routes
 * Reference data and pricing endpoints
 */
const express = require('express');
const catalogController = require('../controllers/catalogController');
const { requireJsonObject } = require('../middleware/validate');

const router = express.Router();

// GET /api/services - Get service catalog
router.get('/services', catalogController.services);

// POST /api/quote - Get price quote
router.post('/quote', requireJsonObject, catalogController.quote);

// POST /api/change - Calculate change
router.post('/change', requireJsonObject, catalogController.change);

module.exports = router;