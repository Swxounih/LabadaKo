/**
 * Domain: Pickup & Delivery Rules
 * Pure functions only — no I/O, no HTTP, no database.
 */

const FULFILLMENT_TYPES = ['dropoff', 'pickup', 'delivery', 'pickup_and_delivery'];

const DELIVERY_KINDS = ['pickup', 'return'];

const DELIVERY_STATUSES = [
  'scheduled',
  'assigned',
  'out_for_delivery',
  'delivered',
  'failed',
  'cancelled',
];

const ACTIVE_DELIVERY_STATUSES = ['scheduled', 'assigned', 'out_for_delivery'];

const DEFAULT_DELIVERY_SLOTS = [
  '8:00 AM - 12:00 PM',
  '1:00 PM - 5:00 PM',
  '6:00 PM - 8:00 PM',
];

/** Delivery legs created for a fulfillment type (in lifecycle order). */
function legsForFulfillment(type) {
  if (type === 'pickup') return ['pickup'];
  if (type === 'delivery') return ['return'];
  if (type === 'pickup_and_delivery') return ['pickup', 'return'];
  return [];
}

function includesPickup(type) {
  return legsForFulfillment(type).includes('pickup');
}

function includesReturn(type) {
  return legsForFulfillment(type).includes('return');
}

function isValidFulfillmentType(type) {
  return FULFILLMENT_TYPES.includes(type);
}

// Delivery status machine
const DELIVERY_TRANSITIONS = {
  scheduled: ['assigned', 'cancelled'],
  assigned: ['out_for_delivery', 'scheduled', 'cancelled'],
  out_for_delivery: ['delivered', 'failed'],
  failed: ['assigned', 'cancelled'],
  delivered: [],
  cancelled: [],
};

function isValidDeliveryTransition(from, to) {
  return (DELIVERY_TRANSITIONS[from] || []).includes(to);
}

function isActiveDeliveryStatus(status) {
  return ACTIVE_DELIVERY_STATUSES.includes(status);
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

/** Flat zone fee per leg; validates non-negative fee. */
function computeLegFee(zoneFee) {
  const fee = Number(zoneFee);
  if (!Number.isFinite(fee) || fee < 0) {
    throw new Error('Invalid delivery zone fee');
  }
  return round2(fee);
}

/** Per-leg fee snapshot math: each pickup/return leg is charged the flat zone fee. */
function computeDeliveryFee({ zoneFee, fulfillmentType }) {
  const legs = legsForFulfillment(fulfillmentType);
  const perLegFee = legs.length ? computeLegFee(zoneFee) : 0;
  return {
    legs,
    perLegFee,
    totalFee: round2(perLegFee * legs.length),
  };
}

function isValidSlot(slot, slots) {
  if (!slot || !Array.isArray(slots)) return false;
  return slots.includes(slot);
}

/**
 * A zone bound to a barangay only covers deliveries to that barangay.
 * Legacy zones (barangayCode null) are not tied to one and accept any address.
 */
function matchesZoneBarangay(zoneBarangayCode, addressBarangayCode) {
  if (!zoneBarangayCode) return true;
  return Boolean(addressBarangayCode) && zoneBarangayCode === addressBarangayCode;
}

/**
 * Street / house / unit no. is required on every delivery order so riders have
 * more than just the barangay. Returns an error message or null.
 */
function deliveryStreetError(value) {
  const street = String(value ?? '').trim();
  if (!street) return 'Street / house / unit no. is required for delivery';
  if (street.length > 200) return 'Street / house / unit no. is too long';
  return null;
}

module.exports = {
  FULFILLMENT_TYPES,
  DELIVERY_KINDS,
  DELIVERY_STATUSES,
  ACTIVE_DELIVERY_STATUSES,
  DEFAULT_DELIVERY_SLOTS,
  DELIVERY_TRANSITIONS,
  legsForFulfillment,
  includesPickup,
  includesReturn,
  isValidFulfillmentType,
  isValidDeliveryTransition,
  isActiveDeliveryStatus,
  computeLegFee,
  computeDeliveryFee,
  isValidSlot,
  matchesZoneBarangay,
  deliveryStreetError,
};
