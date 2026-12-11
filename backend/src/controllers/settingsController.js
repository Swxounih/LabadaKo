/**
 * Settings Controller
 * Handles business settings endpoints
 */
const Settings = require('../models/Settings');
const { badRequest } = require('../middleware/errorHandler');

module.exports = {
  /**
   * GET /api/settings
   * Get business settings
   */
  async get(req, res, next) {
    try {
      const settings = await Settings.getSettings();
      res.json(settings);
    } catch (err) {
      next(err);
    }
  },

  /**
   * PATCH /api/settings
   * Update business settings
   * Body: shopName, address, phone, email, hours, timezone, currency, receiptFooter
   */
  async update(req, res, next) {
    try {
      const updates = req.body;
      const settings = await Settings.updateSettings(updates);
      res.json(settings);
    } catch (err) {
      next(err);
    }
  },

  /**
   * GET /api/settings/hours/:day
   * Get hours for a specific day
   */
  async getHours(req, res, next) {
    try {
      const day = req.params.day;
      const hours = await Settings.getHoursForDay(day);
      if (hours === null) return res.status(404).json({ error: 'Invalid day' });
      res.json({ day, hours });
    } catch (err) {
      next(err);
    }
  },

  /**
   * GET /api/settings/open/:day
   * Check if shop is open on a day
   */
  async isOpen(req, res, next) {
    try {
      const day = req.params.day;
      const open = await Settings.isOpenOnDay(day);
      res.json({ day, open });
    } catch (err) {
      next(err);
    }
  },
};