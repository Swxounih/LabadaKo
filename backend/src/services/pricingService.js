/**
 * Pricing Service
 * Thin adapter over the pure pricing domain, mapping domain errors
 * to application (HTTP-aware) errors.
 */
const { computePrice, computeChange, SERVICE_RATES, ADDONS, MIN_KG, RUSH_SURCHARGE, getAllStatuses } = require('../utils/pricing');
const { STATUSES } = require('../utils/status');
const { badRequest } = require('../middleware/errorHandler');

/**
 * Create pricing service
 * @returns {Object} Pricing service methods
 */
function createPricingService() {
  return {
    /**
     * Get all catalog data (services, addons, pricing rules, statuses)
     * @returns {Object} Catalog data
     */
    getCatalog() {
      return {
        services: SERVICE_RATES,
        addons: ADDONS,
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
    quote({ weightKg, serviceType, rush = false, addons = [] } = {}) {
      try {
        return computePrice({ weightKg, serviceType, rush: !!rush, addons: addons || [] });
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