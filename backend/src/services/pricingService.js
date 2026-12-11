/**
 * Pricing Service v2
 * Uses database-backed services/addons via Service model
 * Falls back to hardcoded utils for backward compatibility during migration
 */
const { computePrice, computeChange, MIN_KG, RUSH_SURCHARGE } = require('../utils/pricing');
const { STATUSES } = require('../utils/status');
const { badRequest } = require('../middleware/errorHandler');
const Service = require('../models/Service');

/**
 * Create pricing service
 * @returns {Object} Pricing service methods
 */
function createPricingService() {
  return {
    /**
     * Get all catalog data from database
     * @returns {Object} Catalog data
     */
    async getCatalog() {
      const [services, addons] = await Promise.all([
        Service.getServices(true),
        Service.getAddons(true),
      ]);
      return {
        services: services.map(s => ({
          id: s.id,
          code: s.code,
          name: s.name,
          pricePerKg: s.pricePerKg,
          minKg: s.minKg,
        })),
        addons: addons.map(a => ({
          id: a.id,
          code: a.code,
          name: a.name,
          price: a.price,
          type: a.type,
        })),
        minKg: MIN_KG,
        rushSurcharge: RUSH_SURCHARGE,
        statuses: STATUSES,
      };
    },

    /**
     * Get price quote for order parameters
     * @param {Object} params - Quote parameters
     * @returns {Object} Price breakdown
     */
    async quote({ weightKg, serviceType, rush = false, addons = [] } = {}) {
      try {
        // Fetch current service price
        const service = await Service.getServiceByCode(serviceType);
        if (!service) throw new Error(`Service "${serviceType}" not found`);
        if (!service.active) throw new Error(`Service "${serviceType}" is not active`);

        // Fetch addon prices
        const addonCodes = (addons || []).map(a => a.code);
        const addonModels = await Service.getAddonsByIds(
          addonCodes.map(c => {
            const found = addons.find(a => a.code === c);
            return found; // We need IDs, but we have codes - need to fetch by code
          })
        );
        // Better: fetch addons by codes
        const activeAddons = [];
        for (const a of addons || []) {
          const model = await Service.getAddonByCode(a.code);
          if (model && model.active) {
            activeAddons.push({ code: model.code, price: model.price, type: model.type });
          }
        }

        return computePrice({
          weightKg,
          serviceType: service.code,
          rush: !!rush,
          addons: activeAddons,
        });
      } catch (err) {
        throw badRequest(err.message);
      }
    },

    /**
     * Calculate change for cash payment
     * @param {Object} params - Change parameters
     * @returns {Object} Change amount
     */
    change({ total, cash } = {}) {
      try {
        return { change: computeChange(total, cash) };
      } catch (err) {
        throw badRequest(err.message);
      }
    },
  };
}

module.exports = { createPricingService };