/**
 * Service Routes
 * Service and addon management endpoints
 */
const express = require('express');
const serviceController = require('../controllers/serviceController');
const { requireJsonObject, validateId } = require('../middleware/validate');

const router = express.Router();

// ============ SERVICES ============

// GET /api/services/list - Get all services (for management)
router.get('/list', serviceController.listServices);

// GET /api/services/:id - Get service by ID
router.get('/:id', validateId(), serviceController.getService);

// POST /api/services - Create service
router.post('/', requireJsonObject, serviceController.createService);

// PATCH /api/services/:id - Update service
router.patch('/:id', validateId(), requireJsonObject, serviceController.updateService);

// PATCH /api/services/:id/deactivate - Deactivate service
router.patch('/:id/deactivate', validateId(), serviceController.deactivateService);

// ============ ADDONS ============

// GET /api/addons/list - Get all addons (for management)
router.get('/addons/list', serviceController.listAddons);

// GET /api/addons/:id - Get addon by ID
router.get('/addons/:id', validateId(), serviceController.getAddon);

// POST /api/addons - Create addon
router.post('/addons', requireJsonObject, serviceController.createAddon);

// PATCH /api/addons/:id - Update addon
router.patch('/addons/:id', validateId(), requireJsonObject, serviceController.updateAddon);

// PATCH /api/addons/:id/deactivate - Deactivate addon
router.patch('/addons/:id/deactivate', validateId(), serviceController.deactivateAddon);

module.exports = router;