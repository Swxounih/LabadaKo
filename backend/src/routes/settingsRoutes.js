/**
 * Settings Routes
 * Business settings endpoints
 */
const express = require('express');
const settingsController = require('../controllers/settingsController');
const { requireJsonObject } = require('../middleware/validate');

const router = express.Router();

// GET /api/settings - Get business settings
router.get('/', settingsController.get);

// PATCH /api/settings - Update business settings
router.patch('/', requireJsonObject, settingsController.update);

// GET /api/settings/hours/:day - Get hours for a day
router.get('/hours/:day', settingsController.getHours);

// GET /api/settings/open/:day - Check if open on a day
router.get('/open/:day', settingsController.isOpen);

module.exports = router;