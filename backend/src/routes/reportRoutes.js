/**
 * Report Routes
 * Reporting endpoints
 */
const express = require('express');
const reportController = require('../controllers/reportController');
const { validateReportDate, validateMinDays } = require('../middleware/validate');

const router = express.Router();

// GET /api/reports/unclaimed - Unclaimed items report
router.get('/unclaimed', validateMinDays, reportController.unclaimed);

// GET /api/reports/daily - Daily sales report
router.get('/daily', validateReportDate, reportController.daily);

module.exports = router;