/**
 * Catalog Controller
 * Handles reference data, price quotes, and change computation
 */
const { createPricingService } = require('../services/pricingService');

const pricingService = createPricingService();

module.exports = {
  /**
   * GET /api/services
   * Get service catalog, add-ons, pricing rules, and statuses
   */
  services(req, res) {
    res.json(pricingService.getCatalog());
  },

  /**
   * POST /api/quote
   * Calculate price for given order parameters
   */
  quote(req, res, next) {
    try {
      res.json(pricingService.quote(req.body));
    } catch (err) {
      next(err);
    }
  },

  /**
   * POST /api/change
   * Calculate change for cash payment
   */
  change(req, res, next) {
    try {
      res.json(pricingService.change(req.body));
    } catch (err) {
      next(err);
    }
  },
};