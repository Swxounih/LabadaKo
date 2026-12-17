/**
 * Settings Routes
 * Business settings endpoints
 */
const express = require('express');
const settingsController = require('../controllers/settingsController');
const deliveryController = require('../controllers/deliveryController');
const { requireJsonObject, validateId } = require('../middleware/validate');

const router = express.Router();

// GET /api/settings - Get business settings
router.get('/', settingsController.get);

// PATCH /api/settings - Update business settings
router.patch('/', requireJsonObject, settingsController.update);

// Delivery zones (OWNER only — mounted under OWNER-gated settings router)
router.get('/delivery-zones', deliveryController.listZones);
router.post('/delivery-zones', requireJsonObject, deliveryController.createZone);
router.patch('/delivery-zones/:id', validateId(), requireJsonObject, deliveryController.updateZone);
router.delete('/delivery-zones/:id', validateId(), deliveryController.deleteZone);

// GET /api/settings/hours/:day - Get hours for a day
router.get('/hours/:day', settingsController.getHours);

// GET /api/settings/open/:day - Check if open on a day
router.get('/open/:day', settingsController.isOpen);

module.exports = router;