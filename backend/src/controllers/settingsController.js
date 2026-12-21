/**
 * Settings Controller
 * Handles business settings endpoints
 */
const Settings = require('../models/Settings');
const { badRequest } = require('../middleware/errorHandler');
const {
  buildAddressFromComponents,
  resolveDeliveryMunicipality,
} = require('../services/addressService');
const { ADDRESS_MAX_LENGTH } = require('../utils/address');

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
      const updates = { ...(req.body || {}) };

      // Structured PH address: validate against PSGC and compose the readable
      // `address` line server-side. `null` clears components (legacy free text).
      if (Object.prototype.hasOwnProperty.call(updates, 'addressComponents')) {
        if (updates.addressComponents === null) {
          updates.addressComponents = null;
        } else {
          const built = await buildAddressFromComponents(updates.addressComponents);
          if (built) {
            updates.address = built.address;
            updates.addressComponents = built.addressComponents;
          } else {
            updates.addressComponents = null;
          }
        }
      }

      if (updates.address !== undefined && updates.address !== null) {
        updates.address = String(updates.address);
        if (updates.address.length > ADDRESS_MAX_LENGTH) {
          throw badRequest('Address is too long.');
        }
      }

      if (updates.deliveryMunicipalityCode !== undefined) {
        if (updates.deliveryMunicipalityCode) {
          const existing = await Settings.getSettings();
          const shopComponents = updates.addressComponents !== undefined
            ? updates.addressComponents
            : existing?.addressComponents || null;
          const resolved = await resolveDeliveryMunicipality(
            updates.deliveryMunicipalityCode,
            shopComponents
          );
          updates.deliveryMunicipalityCode = resolved.code;
          if (resolved.name) updates.deliveryMunicipality = resolved.name;
        } else {
          updates.deliveryMunicipalityCode = null;
        }
      }

      if (updates.deliveryMunicipality !== undefined) {
        updates.deliveryMunicipality = String(updates.deliveryMunicipality || '').trim().slice(0, 100);
      }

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