/**
 * Track Routes
 * Public customer claim-stub lookup
 */
const express = require('express');
const trackController = require('../controllers/trackController');
const { validateClaimNo } = require('../middleware/validate');

const router = express.Router();

// GET /api/track/:claimNo/events - Live status updates (SSE, public)
router.get('/:claimNo/events', validateClaimNo(), trackController.streamStatus);

// GET /api/track/:claimNo - Lookup order by claim number
router.get('/:claimNo', validateClaimNo(), trackController.lookup);

module.exports = router;