/**
 * Catalog Controller v2
 * Handles reference data, price quotes, and change computation
 * Uses database-backed services/addons
 */
const { createPricingService } = require('../services/pricingService');
const { createDeliveryService } = require('../services/deliveryService');
const Settings = require('../models/Settings');

const pricingService = createPricingService();
const deliveryService = createDeliveryService();

module.exports = {
  /**
   * GET /api/public/info
   * Public shop info + delivery coverage/slots for the landing page & intake.
   */
  async publicInfo(req, res, next) {
    try {
      const [settings, delivery] = await Promise.all([
        Settings.getSettings(),
        deliveryService.getConfig(),
      ]);
      res.json({
        shopName: settings?.shopName || 'LabadaKo',
        address: settings?.address || '',
        phone: settings?.phone || '',
        email: settings?.email || '',
        hours: settings?.hours || {},
        timezone: settings?.timezone || 'Asia/Manila',
        currency: settings?.currency || 'PHP',
        ...delivery,
      });
    } catch (err) {
      next(err);
    }
  },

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