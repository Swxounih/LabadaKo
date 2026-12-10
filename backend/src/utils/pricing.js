/**
 * Domain: Pricing Rules
 * Pure functions only — no I/O, no HTTP, no database.
 * All money values are in Philippine Peso (PHP).
 */

// Price per kilogram for each service type
const SERVICE_RATES = {
  wash_only: { label: 'Wash Only', perKg: 30 },
  wash_dry: { label: 'Wash & Dry', perKg: 45 },
  wash_dry_fold: { label: 'Wash, Dry & Fold', perKg: 60 },
  dry_clean: { label: 'Dry Clean', perKg: 120 },
  ironing: { label: 'Ironing Only', perKg: 40 }
};

const MIN_KG = 3;            // minimum billable weight per load
const RUSH_SURCHARGE = 0.25; // +25% for same-day rush

const ADDONS = {
  fabric_conditioner: 15,
  stain_treatment: 25,
  extra_detergent: 10
};

/**
 * Round to 2 decimal places (centavos)
 * @param {number} n - Number to round
 * @returns {number} Rounded to 2 decimal places
 */
function round2(n) {
  return Math.round(n * 100) / 100;
}

/**
 * Billable weight: actual weight, but never below the minimum
 * @param {number} weightKg - Weight in kilograms
 * @returns {number} Billable weight (at least MIN_KG)
 * @throws {Error} If weight is not a positive number
 */
function billableWeight(weightKg) {
  const w = Number(weightKg);
  if (!Number.isFinite(w) || w <= 0) {
    throw new Error('Weight must be a positive number');
  }
  return w < MIN_KG ? MIN_KG : w;
}

/**
 * Check if service type is valid
 * @param {string} serviceType - Service type key
 * @returns {boolean} True if valid
 */
function isValidService(serviceType) {
  return Object.prototype.hasOwnProperty.call(SERVICE_RATES, serviceType);
}

/**
 * Compute full price breakdown for an order
 * @param {Object} params - Order parameters
 * @param {number} params.weightKg - Weight in kilograms
 * @param {string} params.serviceType - Service type key
 * @param {boolean} [params.rush=false] - Rush order flag
 * @param {string[]} [params.addons=[]] - Array of add-on keys
 * @returns {Object} Price breakdown
 * @throws {Error} If service type or add-on is invalid
 */
function computePrice({ weightKg, serviceType, rush = false, addons = [] }) {
  if (!isValidService(serviceType)) {
    throw new Error(`Unknown service type: ${serviceType}`);
  }

  const rate = SERVICE_RATES[serviceType].perKg;
  const billKg = billableWeight(weightKg);

  const base = billKg * rate;                                  // multiplication
  const addonTotal = addons.reduce((sum, a) => {
    if (!(a in ADDONS)) throw new Error(`Unknown add-on: ${a}`);
    return sum + ADDONS[a];                                    // addition
  }, 0);
  const rushFee = rush ? base * RUSH_SURCHARGE : 0;            // percentage
  const total = base + addonTotal + rushFee;

  return {
    billableKg: round2(billKg),
    ratePerKg: rate,
    base: round2(base),
    addonTotal: round2(addonTotal),
    rushFee: round2(rushFee),
    total: round2(total)
  };
}

/**
 * Calculate change due for a cash payment
 * @param {number} total - Order total
 * @param {number} cashGiven - Cash provided by customer
 * @returns {number} Change due
 * @throws {Error} If cash is insufficient
 */
function computeChange(total, cashGiven) {
  const change = Number(cashGiven) - Number(total);           // subtraction
  if (change < 0) throw new Error('Insufficient cash');
  return round2(change);
}

/**
 * Generate next claim number for today
 * @param {number} sequence - Sequence number for today
 * @returns {string} Claim number (LS-YYYYMMDD-NNNN)
 */
function generateClaimNo(sequence) {
  const now = new Date();
  const ymd = now.toISOString().slice(0, 10).replace(/-/g, '');
  const prefix = `LS-${ymd}-`;
  const seq = String(sequence).padStart(4, '0');
  return prefix + seq;
}

module.exports = {
  SERVICE_RATES,
  ADDONS,
  MIN_KG,
  RUSH_SURCHARGE,
  round2,
  billableWeight,
  isValidService,
  computePrice,
  computeChange,
  generateClaimNo,
};