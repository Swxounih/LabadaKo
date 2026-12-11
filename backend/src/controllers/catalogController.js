/**
 * Catalog Controller v2
 * Handles reference data, price quotes, and change computation
 * Uses database-backed services/addons
 */
const { createPricingService } = require('../services/pricingService');

const pricingService = createPricingService();

module.exports = {
  /**
   * GET /api/services
   * Get service catalog, add-ons, pricing rules, and statuses
   */
  async services(req, res, next) {
    try {
      res.json(await pricingService.getCatalog());
    } catch (err) {
      next(err);
    }
  },

  /**
   * POST /api/quote
   * Calculate price for given order parameters
   */
  async quote(req, res, next) {
    try {
      res.json(await pricingService.quote(req.body));
    } catch (err) {
      next(err);
    }
  },

  /**
   * POST /api/change
   * Calculate change for cash payment
   */
  async change(req, res, next) {
    try {
      res.json(pricingService.change(req.body));
    } catch (err) {
      next(err);
    }
  },
};