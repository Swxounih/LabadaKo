/**
 * Delivery Routes
 * Staff pickup & delivery management endpoints
 */
const express = require('express');
const deliveryController = require('../controllers/deliveryController');
const { validateId } = require('../middleware/validate');

const router = express.Router();

// GET /api/deliveries - List deliveries with filters
router.get('/', deliveryController.list);

// GET /api/deliveries/config - Delivery config + active zones
router.get('/config', deliveryController.config);

// GET /api/deliveries/riders - Active staff accounts eligible as riders
router.get('/riders', deliveryController.riders);

// GET /api/deliveries/:id - Delivery detail (with events)
router.get('/:id', validateId(), deliveryController.detail);

// PATCH /api/deliveries/:id/assign - Assign an active staff rider
router.patch('/:id/assign', validateId(), deliveryController.assign);

// PATCH /api/deliveries/:id/unassign - Return to scheduled
router.patch('/:id/unassign', validateId(), deliveryController.unassign);

// PATCH /api/deliveries/:id/dispatch - Mark out for delivery
router.patch('/:id/dispatch', validateId(), deliveryController.dispatch);

// PATCH /api/deliveries/:id/deliver - Mark delivered (pickup needs weightKg; return needs full payment / COD payment)
router.patch('/:id/deliver', validateId(), deliveryController.deliver);

// PATCH /api/deliveries/:id/fail - Mark failed with reason
router.patch('/:id/fail', validateId(), deliveryController.fail);

// PATCH /api/deliveries/:id/cancel - Cancel a pending/failed leg
router.patch('/:id/cancel', validateId(), deliveryController.cancel);

module.exports = router;
