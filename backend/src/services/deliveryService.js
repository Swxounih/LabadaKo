/**
 * Delivery Service
 * Business rules for pickup & delivery legs, doorstep weighing, rider flow,
 * and COD collection on return delivery. Knows the rules, never SQL, never req/res.
 */
const Delivery = require('../models/Delivery');
const DeliveryZone = require('../models/DeliveryZone');
const Order = require('../models/Order');
const Service = require('../models/Service');
const Settings = require('../models/Settings');
const User = require('../models/User');
const { attachOrderDetails } = require('./orderDetails');
const { publishOrder } = require('../realtime/orderEvents');
const { badRequest, notFound } = require('../middleware/errorHandler');
const { computePrice, round2 } = require('../utils/pricing');
const { getLocalToday } = require('../utils/dates');
const {
  legsForFulfillment,
  includesPickup,
  isValidFulfillmentType,
  isValidDeliveryTransition,
  computeLegFee,
  computeDeliveryFee,
  isValidSlot,
  matchesZoneBarangay,
  deliveryStreetError,
} = require('../utils/delivery');

const PAYMENT_METHODS = ['cash', 'ewallet', 'bank_transfer', 'card', 'other'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function validateDate(value, label) {
  if (typeof value !== 'string' || !DATE_RE.test(value)) {
    throw badRequest(`${label} must be a date in YYYY-MM-DD format`);
  }
  const parsed = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw badRequest(`${label} is not a valid date`);
  }
  if (value < getLocalToday()) {
    throw badRequest(`${label} cannot be in the past`);
  }
  return value;
}

function createDeliveryService() {
  async function refreshOrderAndPublish(orderId) {
    const order = await Order.findById(orderId);
    if (!order) return null;
    const detailed = await attachOrderDetails(order);
    publishOrder(detailed);
    return detailed;
  }

  async function getDeliveryOrThrow(id) {
    const delivery = await Delivery.findById(id);
    if (!delivery) throw notFound('Delivery not found');
    return delivery;
  }

  function requireTransition(delivery, to) {
    if (!isValidDeliveryTransition(delivery.status, to)) {
      throw badRequest(`Cannot change delivery from ${delivery.status} to ${to}`);
    }
  }

  /** Public/staff delivery configuration + active zones. */
  async function getConfig() {
    const [settings, zones] = await Promise.all([
      Settings.getSettings(),
      DeliveryZone.listZones({ activeOnly: true }),
    ]);
    // Shop address parts describe the same province/region as the delivery
    // municipality; the intake form composes full delivery addresses for
    // covered barangays without another PSGC round-trip.
    const shopAddress = settings?.addressComponents || {};
    return {
      deliveryEnabled: settings?.deliveryEnabled ?? true,
      deliveryMunicipality: settings?.deliveryMunicipality || 'Your Municipality',
      deliveryMunicipalityCode: settings?.deliveryMunicipalityCode || null,
      deliveryRegionCode: shopAddress.regionCode || null,
      deliveryRegionName: shopAddress.regionName || '',
      deliveryProvinceCode: shopAddress.provinceCode || null,
      deliveryProvinceName: shopAddress.provinceName || '',
      deliverySlots: settings?.deliverySlots || [],
      deliveryInstructions: settings?.deliveryInstructions || '',
      zones: zones.map((z) => ({
        id: z.id,
        name: z.name,
        barangayCode: z.barangayCode || null,
        fee: z.fee,
        etaText: z.etaText,
      })),
    };
  }

  /**
   * Validate fulfillment type / address / zone / slots for a new order and
   * build the delivery legs (with per-leg fee snapshots) to insert.
   */
  async function prepareOrderLegs(input = {}) {
    const fulfillmentType = input.fulfillmentType || 'dropoff';
    if (!isValidFulfillmentType(fulfillmentType)) {
      throw badRequest('Invalid fulfillment type');
    }

    const legs = legsForFulfillment(fulfillmentType);
    if (legs.length === 0) {
      return { fulfillmentType, deliveryFee: 0, legs: [] };
    }

    const settings = await Settings.getSettings();
    if (!settings?.deliveryEnabled) {
      throw badRequest('Pickup & delivery is currently unavailable');
    }

    const address = String(input.deliveryAddress || '').trim();
    if (!address) throw badRequest('Delivery address is required');
    if (address.length > 500) throw badRequest('Delivery address is too long');

    const streetIssue = deliveryStreetError(input.deliveryStreet);
    if (streetIssue) throw badRequest(streetIssue);

    const zoneId = Number(input.deliveryZoneId);
    if (!Number.isInteger(zoneId) || zoneId <= 0) {
      throw badRequest('Delivery zone is required');
    }
    const zone = await DeliveryZone.findById(zoneId);
    if (!zone || !zone.active) {
      throw badRequest('Selected delivery zone is not available');
    }

    // Barangay-based zones only cover deliveries to their own barangay, so the
    // address's barangay code (sent with the composed address) must match.
    let addressBarangayCode = null;
    if (input.deliveryBarangayCode !== undefined && input.deliveryBarangayCode !== null && input.deliveryBarangayCode !== '') {
      addressBarangayCode = String(input.deliveryBarangayCode).trim();
      if (!/^\d{10}$/.test(addressBarangayCode)) {
        throw badRequest('Invalid delivery barangay code');
      }
    }
    if (!matchesZoneBarangay(zone.barangayCode, addressBarangayCode)) {
      throw badRequest('Delivery address barangay does not match the selected delivery zone');
    }

    const slots = settings.deliverySlots || [];
    const builtLegs = [];

    for (const kind of legs) {
      const isPickup = kind === 'pickup';
      const label = isPickup ? 'Pickup' : 'Delivery';
      const dateRaw = isPickup
        ? input.pickupDate
        : (input.returnDate ?? input.deliveryDate);
      const slotRaw = isPickup
        ? input.pickupSlot
        : (input.returnSlot ?? input.deliverySlot);

      const scheduledDate = validateDate(dateRaw, `${label} date`);
      const slotLabel = String(slotRaw || '').trim();
      if (!slotLabel) throw badRequest(`${label} time slot is required`);
      if (!isValidSlot(slotLabel, slots)) {
        throw badRequest(`${label} time slot is not available`);
      }

      builtLegs.push({
        kind,
        address,
        zoneId: zone.id,
        zoneName: zone.name,
        fee: computeLegFee(zone.fee),
        scheduledDate,
        slotLabel,
      });
    }

    const { totalFee } = computeDeliveryFee({ zoneFee: zone.fee, fulfillmentType });
    return { fulfillmentType, deliveryFee: totalFee, legs: builtLegs };
  }

  /**
   * Record the actual weight at pickup and compute the order price from the
   * DB catalog. Only allowed once, on pickup orders whose price is pending.
   */
  async function weighOrder(orderId, weightKg, userId, { publish = true } = {}) {
    const order = await Order.findById(orderId);
    if (!order) throw notFound('Order not found');
    if (!includesPickup(order.fulfillmentType)) {
      throw badRequest('Weight can only be recorded at pickup for pickup orders');
    }
    if (order.weightKg !== null) {
      throw badRequest('Weight has already been recorded for this order');
    }

    const weight = round2(Number(weightKg));
    if (!Number.isFinite(weight) || weight <= 0) {
      throw badRequest('Weight must be greater than 0');
    }
    if (weight > 9999.99) {
      throw badRequest('Weight is too high');
    }

    const service = await Service.getServiceById(order.service.id);
    if (!service) throw badRequest('Service not found');

    const savedAddons = await Order.getOrderAddons(orderId);
    const addons = savedAddons.map((a) => ({
      code: a.code,
      price: a.type === 'percent' ? a.priceAtTime : a.priceAtTime * (a.quantity || 1),
      type: a.type,
    }));

    const price = computePrice({
      weightKg: weight,
      ratePerKg: service.pricePerKg,
      minKg: service.minKg,
      rush: order.rush,
      addons,
    });
    const deliveryFee = round2(Number(order.deliveryFee) || 0);
    const total = round2(price.total + deliveryFee);

    const affected = await Order.setWeighedPrice(orderId, {
      weightKg: weight,
      base: price.base,
      addonTotal: price.addonTotal,
      rushFee: price.rushFee,
      total,
      weighedBy: userId,
    });
    if (affected === 0) {
      throw badRequest('Weight has already been recorded for this order');
    }

    const updated = await Order.findById(orderId);
    const detailed = await attachOrderDetails(updated);
    if (publish) publishOrder(detailed);
    return detailed;
  }

  return {
    getConfig,
    prepareOrderLegs,
    weighOrder,

    async listDeliveries(filters = {}) {
      return Delivery.listDeliveries(filters);
    },

    async getDelivery(id) {
      return getDeliveryOrThrow(id);
    },

    async listRiders() {
      return Delivery.listRiders();
    },

    async assign(id, riderId, changedBy) {
      const delivery = await getDeliveryOrThrow(id);
      if (delivery.status === 'delivered' || delivery.status === 'cancelled') {
        throw badRequest(`Cannot assign a rider to a ${delivery.status} delivery`);
      }
      if (delivery.status === 'out_for_delivery') {
        throw badRequest('Delivery is already out for delivery');
      }
      if (delivery.status === 'failed') {
        requireTransition(delivery, 'assigned');
      } else if (delivery.status !== 'assigned') {
        requireTransition(delivery, 'assigned');
      }

      const rid = Number(riderId);
      if (!Number.isInteger(rid) || rid <= 0) throw badRequest('Rider is required');
      const rider = await User.findById(rid);
      if (!rider || !rider.active) {
        throw badRequest('Rider must be an active staff account');
      }

      await Delivery.setRider(id, rid);
      await Delivery.addEvent(id, 'assigned', `Assigned to ${rider.fullName}`, changedBy);
      await refreshOrderAndPublish(delivery.orderId);
      return Delivery.findById(id);
    },

    async unassign(id, changedBy) {
      const delivery = await getDeliveryOrThrow(id);
      requireTransition(delivery, 'scheduled');
      await Delivery.unassign(id);
      await Delivery.addEvent(id, 'scheduled', 'Rider unassigned', changedBy);
      await refreshOrderAndPublish(delivery.orderId);
      return Delivery.findById(id);
    },

    async dispatch(id, changedBy) {
      const delivery = await getDeliveryOrThrow(id);
      requireTransition(delivery, 'out_for_delivery');
      const now = new Date();
      await Delivery.setStatus(id, 'out_for_delivery', { dispatchedAt: now });
      await Delivery.addEvent(id, 'out_for_delivery', 'Out for delivery', changedBy);
      await refreshOrderAndPublish(delivery.orderId);
      return Delivery.findById(id);
    },

    async deliver(id, changedBy, body = {}) {
      const delivery = await getDeliveryOrThrow(id);
      requireTransition(delivery, 'delivered');

      let order = await Order.findById(delivery.orderId);
      if (!order) throw notFound('Order not found');

      if (delivery.kind === 'pickup') {
        if (order.weightKg === null) {
          if (body.weightKg === undefined || body.weightKg === null || body.weightKg === '') {
            throw badRequest('Enter the actual weight before completing pickup');
          }
          await weighOrder(order.id, body.weightKg, changedBy, { publish: false });
          order = await Order.findById(delivery.orderId);
        }
      } else if (delivery.kind === 'return') {
        if (order.status !== 'ready' && order.status !== 'claimed') {
          throw badRequest('Order must be ready before delivering the return leg');
        }

        const payments = await Order.getOrderPayments(order.id);
        const paidAmount = payments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
        const fullyPaid = order.paid || paidAmount >= Number(order.total) - 0.005;

        if (!fullyPaid) {
          if (!body.payment) {
            throw badRequest('Collect the full payment before marking this return delivery as delivered');
          }
          const remaining = round2(Number(order.total) - paidAmount);
          if (remaining <= 0) {
            // Defensive: already covered
          } else {
            const method = body.payment.method || 'cash';
            if (!PAYMENT_METHODS.includes(method)) {
              throw badRequest('A valid payment method is required');
            }
            const reference = String(body.payment.reference || '').trim() || null;
            if (method !== 'cash' && !reference) {
              throw badRequest('Payment reference is required for non-cash payments');
            }
            let tendered = remaining;
            if (method === 'cash' && body.payment.tenderedAmount !== undefined
              && body.payment.tenderedAmount !== null && body.payment.tenderedAmount !== '') {
              tendered = round2(Number(body.payment.tenderedAmount));
              if (!Number.isFinite(tendered) || tendered < remaining) {
                throw badRequest('Amount received must be at least the payment amount');
              }
            }
            await Order.recordPayment({
              orderId: order.id,
              amount: remaining,
              tenderedAmount: tendered,
              method,
              reference,
              receivedBy: changedBy,
              notes: body.payment.notes || 'Collected on delivery',
            });
            order = await Order.findById(delivery.orderId);
          }
        }
      }

      const now = new Date();
      await Delivery.setStatus(id, 'delivered', { deliveredAt: now });
      await Delivery.addEvent(id, 'delivered', 'Delivered', changedBy);

      if (delivery.kind === 'return') {
        // Return leg delivered completes the order (payment already verified above)
        if (order.status !== 'claimed') {
          await Order.updateStatus(order.id, 'claimed', changedBy);
        }
      }

      const detailedOrder = await refreshOrderAndPublish(delivery.orderId);
      const updatedDelivery = await Delivery.findById(id);
      return { delivery: updatedDelivery, order: detailedOrder };
    },

    async fail(id, changedBy, reason) {
      const delivery = await getDeliveryOrThrow(id);
      requireTransition(delivery, 'failed');
      const cleaned = String(reason || '').trim();
      if (!cleaned) throw badRequest('Failure reason is required');
      const now = new Date();
      await Delivery.setStatus(id, 'failed', {
        failedAt: now,
        failureReason: cleaned.slice(0, 255),
      });
      await Delivery.addEvent(id, 'failed', cleaned.slice(0, 255), changedBy);
      await refreshOrderAndPublish(delivery.orderId);
      return Delivery.findById(id);
    },

    async cancel(id, changedBy, reason) {
      const delivery = await getDeliveryOrThrow(id);
      requireTransition(delivery, 'cancelled');
      await Delivery.setStatus(id, 'cancelled');
      await Delivery.addEvent(id, 'cancelled', String(reason || '').trim() || 'Delivery cancelled', changedBy);
      await refreshOrderAndPublish(delivery.orderId);
      return Delivery.findById(id);
    },
  };
}

module.exports = { createDeliveryService };
