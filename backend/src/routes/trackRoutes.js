/**
 * Track Routes
 * Public customer claim-stub lookup
 */
const express = require('express');
const trackController = require('../controllers/trackController');
const { validateClaimNo } = require('../middleware/validate');
const { trackLimiter } = require('../middleware/rateLimit');

const router = express.Router();

// GET /api/track/:claimNo/events - Live status updates (SSE, public)
router.get('/:claimNo/events', validateClaimNo(), trackController.streamStatus);

// GET /api/track/:claimNo - Lookup order by claim number
// (Rate-limited; the SSE events route above is intentionally not limited —
// it is a long-lived stream, not a lookup.)
router.get('/:claimNo', trackLimiter, validateClaimNo(), trackController.lookup);

module.exports = router;