/**
 * Delivery Controller
 * Staff pickup & delivery management + delivery zone admin
 */
const { createDeliveryService } = require('../services/deliveryService');
const DeliveryZone = require('../models/DeliveryZone');
const { badRequest, notFound } = require('../middleware/errorHandler');
const { round2 } = require('../utils/pricing');

const deliveryService = createDeliveryService();

function validateZonePayload(body, { partial = false } = {}) {
  const updates = {};

  if (body.name !== undefined || !partial) {
    const name = String(body.name || '').trim();
    if (!name) throw badRequest('Zone name is required');
    if (name.length > 100) throw badRequest('Zone name is too long');
    updates.name = name;
  }

  if (body.fee !== undefined || !partial) {
    const fee = round2(Number(body.fee ?? 0));
    if (!Number.isFinite(fee) || fee < 0) throw badRequest('Zone fee must be 0 or greater');
    updates.fee = fee;
  }

  if (body.etaText !== undefined) {
    const eta = String(body.etaText || '').trim();
    if (eta.length > 100) throw badRequest('ETA text is too long');
    updates.etaText = eta || null;
  }

  if (body.sortOrder !== undefined) {
    const order = Number(body.sortOrder);
    if (!Number.isInteger(order) || order < 0) throw badRequest('Sort order must be a non-negative integer');
    updates.sortOrder = order;
  }

  if (body.active !== undefined) {
    updates.active = body.active ? 1 : 0;
  }

  return updates;
}

module.exports = {
  // ----- Staff delivery endpoints -----

  async list(req, res, next) {
    try {
      const { status, kind, date, riderId, q } = req.query;
      const result = await deliveryService.listDeliveries({
        status,
        kind,
        date: date || undefined,
        riderId: riderId ? parseInt(riderId, 10) : undefined,
        q: q || undefined,
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  async config(req, res, next) {
    try {
      res.json(await deliveryService.getConfig());
    } catch (err) {
      next(err);
    }
  },

  async riders(req, res, next) {
    try {
      res.json({ riders: await deliveryService.listRiders() });
    } catch (err) {
      next(err);
    }
  },

  async detail(req, res, next) {
    try {
      res.json(await deliveryService.getDelivery(req.params.idNum));
    } catch (err) {
      next(err);
    }
  },

  async assign(req, res, next) {
    try {
      const { riderId } = req.body || {};
      const delivery = await deliveryService.assign(req.params.idNum, riderId, req.user?.id || null);
      res.json(delivery);
    } catch (err) {
      next(err);
    }
  },

  async unassign(req, res, next) {
    try {
      const delivery = await deliveryService.unassign(req.params.idNum, req.user?.id || null);
      res.json(delivery);
    } catch (err) {
      next(err);
    }
  },

  async dispatch(req, res, next) {
    try {
      const delivery = await deliveryService.dispatch(req.params.idNum, req.user?.id || null);
      res.json(delivery);
    } catch (err) {
      next(err);
    }
  },

  async deliver(req, res, next) {
    try {
      const result = await deliveryService.deliver(req.params.idNum, req.user?.id || null, req.body || {});
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  async fail(req, res, next) {
    try {
      const { reason } = req.body || {};
      const delivery = await deliveryService.fail(req.params.idNum, req.user?.id || null, reason);
      res.json(delivery);
    } catch (err) {
      next(err);
    }
  },

  async cancel(req, res, next) {
    try {
      const { reason } = req.body || {};
      const delivery = await deliveryService.cancel(req.params.idNum, req.user?.id || null, reason);
      res.json(delivery);
    } catch (err) {
      next(err);
    }
  },

  // ----- Delivery zone admin (OWNER via settings route) -----

  async listZones(req, res, next) {
    try {
      const zones = await DeliveryZone.listZones();
      res.json({ zones });
    } catch (err) {
      next(err);
    }
  },

  async createZone(req, res, next) {
    try {
      const updates = validateZonePayload(req.body || {});
      const zone = await DeliveryZone.createZone(updates);
      res.status(201).json(zone);
    } catch (err) {
      next(err);
    }
  },

  async updateZone(req, res, next) {
    try {
      const existing = await DeliveryZone.findById(req.params.idNum);
      if (!existing) return next(notFound('Zone not found'));
      const updates = validateZonePayload(req.body || {}, { partial: true });
      const zone = await DeliveryZone.updateZone(req.params.idNum, updates);
      res.json(zone);
    } catch (err) {
      next(err);
    }
  },

  async deleteZone(req, res, next) {
    try {
      const existing = await DeliveryZone.findById(req.params.idNum);
      if (!existing) return next(notFound('Zone not found'));
      await DeliveryZone.deleteZone(req.params.idNum);
      res.json({ success: true });
    } catch (err) {
      next(err);
    }
  },
};
