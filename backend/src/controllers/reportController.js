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

  /**
   * GET /api/reports/range
   * Sales report for a range, optionally compared with the previous period.
   * Query params: from, to (YYYY-MM-DD), compare=1
   */
  async range(req, res, next) {
    try {
      const { from, to, compare } = req.query;

      if (!from || !to) {
        throw badRequest('Both from and to dates are required (YYYY-MM-DD)');
      }

      if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) {
        throw badRequest('Dates must be in YYYY-MM-DD format');
      }

      const fromTime = new Date(`${from}T00:00:00Z`).getTime();
      const toTime = new Date(`${to}T00:00:00Z`).getTime();

      if (Number.isNaN(fromTime) || Number.isNaN(toTime)) {
        throw badRequest('Invalid date');
      }

      if (fromTime > toTime) {
        throw badRequest('The start date must be before the end date');
      }

      const span = Math.floor((toTime - fromTime) / 86400000) + 1;
      if (span > 366) {
        throw badRequest('Date range cannot be longer than one year');
      }

      const data = await reportService.range(from, to, {
        compare: compare === '1' || compare === 'true',
      });
      res.json(data);
    } catch (err) {
      next(err);
    }
  },
};