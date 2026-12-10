/**
 * Report Controller
 * Handles reporting endpoints
 */
const { createReportService } = require('../services/reportService');
const { toLocalDate, DEFAULT_TZ_OFFSET_HOURS } = require('../utils/dates');
const { badRequest } = require('../middleware/errorHandler');

const reportService = createReportService();

module.exports = {
  /**
   * GET /api/reports/unclaimed
   * Unclaimed items report
   * Query param: minDays (default: 0)
   */
  async unclaimed(req, res, next) {
    try {
      const minDays = req.query.minDays ? parseInt(req.query.minDays, 10) : 0;
      const data = await reportService.unclaimed(minDays);
      res.json(data);
    } catch (err) {
      next(err);
    }
  },

  /**
   * GET /api/reports/daily
   * Daily sales report
   * Query param: date (YYYY-MM-DD, default: today in Manila time)
   */
  async daily(req, res, next) {
    try {
      let date = req.query.date;

      if (!date) {
        date = toLocalDate(new Date(), DEFAULT_TZ_OFFSET_HOURS);
      }

      // Validate date format
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        throw badRequest('Date must be in YYYY-MM-DD format');
      }

      const data = await reportService.dailySales(date, DEFAULT_TZ_OFFSET_HOURS);
      res.json(data);
    } catch (err) {
      next(err);
    }
  },
};