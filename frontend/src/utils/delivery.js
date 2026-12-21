/**
 * Pickup & delivery presentation helpers — labels, legs, status tones.
 * Mirrors backend/src/utils/delivery.js (pure display metadata).
 */

export const FULFILLMENTS = {
  dropoff: {
    label: 'Drop-off',
    short: 'Drop-off',
    legs: [],
    description: 'Customer brings and claims the laundry at the counter.',
  },
  pickup: {
    label: 'Pickup only',
    short: 'Pickup',
    legs: ['pickup'],
    description: 'A rider collects the laundry from the customer. Weight is recorded at pickup.',
  },
  delivery: {
    label: 'Delivery only',
    short: 'Delivery',
    legs: ['return'],
    description: 'Customer drops off, and we deliver the finished laundry back.',
  },
  pickup_and_delivery: {
    label: 'Pickup + delivery',
    short: 'Pickup + delivery',
    legs: ['pickup', 'return'],
    description: 'We collect the laundry and deliver it back when it is ready.',
  },
};

export const FULFILLMENT_ORDER = ['dropoff', 'pickup', 'delivery', 'pickup_and_delivery'];

export const DELIVERY_STATUS = {
  scheduled: { label: 'Scheduled', variant: 'default' },
  assigned: { label: 'Assigned', variant: 'brand' },
  out_for_delivery: { label: 'Out for delivery', variant: 'warning' },
  delivered: { label: 'Delivered', variant: 'success' },
  failed: { label: 'Failed', variant: 'danger' },
  cancelled: { label: 'Cancelled', variant: 'default' },
};

export const DELIVERY_KIND_LABEL = {
  pickup: 'Pickup',
  return: 'Return delivery',
};

export const ACTIVE_DELIVERY_STATUSES = ['scheduled', 'assigned', 'out_for_delivery'];

export function getFulfillmentMeta(type) {
  return FULFILLMENTS[type] || FULFILLMENTS.dropoff;
}

export function getFulfillmentLabel(type) {
  return getFulfillmentMeta(type).label;
}

export function getFulfillmentLegs(type) {
  return getFulfillmentMeta(type).legs;
}

export function includesPickup(type) {
  return getFulfillmentLegs(type).includes('pickup');
}

export function includesReturn(type) {
  return getFulfillmentLegs(type).includes('return');
}

export function getDeliveryStatusMeta(status) {
  return DELIVERY_STATUS[status] || { label: status, variant: 'default' };
}

export function getDeliveryKindLabel(kind) {
  return DELIVERY_KIND_LABEL[kind] || kind;
}

/** Pickup weight is entered at the doorstep for pickup-inclusive orders. */
export function isPricePending(order) {
  if (!order) return false;
  if (order.pricePending === true) return true;
  return order.weightKg === null || order.weightKg === undefined;
}
