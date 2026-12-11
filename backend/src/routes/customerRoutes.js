/**
 * Customer Routes
 * Customer management endpoints
 */
const express = require('express');
const customerController = require('../controllers/customerController');
const { requireJsonObject, validateId } = require('../middleware/validate');

const router = express.Router();

// GET /api/customers - List customers
router.get('/', customerController.list);

// GET /api/customers/search/phone/:phone - Find by phone
router.get('/search/phone/:phone', customerController.findByPhone);

// GET /api/customers/:id - Get customer detail
router.get('/:id', validateId(), customerController.detail);

// POST /api/customers - Create customer
router.post('/', requireJsonObject, customerController.create);

// PATCH /api/customers/:id - Update customer
router.patch('/:id', validateId(), requireJsonObject, customerController.update);

module.exports = router;