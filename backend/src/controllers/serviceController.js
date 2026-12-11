/**
 * Service Controller
 * Handles service and addon management endpoints
 */
const Service = require('../models/Service');
const { badRequest } = require('../middleware/errorHandler');

module.exports = {
  // ============ SERVICES ============

  /**
   * GET /api/services/list
   * Get all services (including inactive for management)
   * Query param: activeOnly (default true)
   */
  async listServices(req, res, next) {
    try {
      const activeOnly = req.query.activeOnly !== 'false';
      const services = await Service.getServices(activeOnly);
      res.json(services);
    } catch (err) {
      next(err);
    }
  },

  /**
   * GET /api/services/:id
   * Get service by ID
   */
  async getService(req, res, next) {
    try {
      const id = parseInt(req.params.id, 10);
      const service = await Service.getServiceById(id);
      if (!service) return res.status(404).json({ error: 'Service not found' });
      res.json(service);
    } catch (err) {
      next(err);
    }
  },

  /**
   * POST /api/services
   * Create a new service
   * Body: code, name, description, pricePerKg, minKg, active, sortOrder
   */
  async createService(req, res, next) {
    try {
      const { code, name, description, pricePerKg, minKg, active, sortOrder } = req.body;

      if (!code || !name || pricePerKg === undefined) {
        return next(badRequest('Code, name, and price per kg are required'));
      }

      const existing = await Service.getServiceByCode(code);
      if (existing) return next(badRequest('Service code already exists'));

      const service = await Service.createService({
        code,
        name,
        description,
        pricePerKg,
        minKg: minKg || 3,
        active: active !== false,
        sortOrder: sortOrder || 0,
      });
      res.status(201).json(service);
    } catch (err) {
      next(err);
    }
  },

  /**
   * PATCH /api/services/:id
   * Update service
   */
  async updateService(req, res, next) {
    try {
      const id = parseInt(req.params.id, 10);
      const updates = req.body;
      const service = await Service.updateService(id, updates);
      if (!service) return res.status(404).json({ error: 'Service not found' });
      res.json(service);
    } catch (err) {
      next(err);
    }
  },

  /**
   * PATCH /api/services/:id/deactivate
   * Deactivate service (soft delete)
   */
  async deactivateService(req, res, next) {
    try {
      const id = parseInt(req.params.id, 10);
      const service = await Service.deactivateService(id);
      if (!service) return res.status(404).json({ error: 'Service not found' });
      res.json(service);
    } catch (err) {
      next(err);
    }
  },

  // ============ ADDONS ============

  /**
   * GET /api/addons/list
   * Get all addons (including inactive for management)
   * Query param: activeOnly (default true)
   */
  async listAddons(req, res, next) {
    try {
      const activeOnly = req.query.activeOnly !== 'false';
      const addons = await Service.getAddons(activeOnly);
      res.json(addons);
    } catch (err) {
      next(err);
    }
  },

  /**
   * GET /api/addons/:id
   * Get addon by ID
   */
  async getAddon(req, res, next) {
    try {
      const id = parseInt(req.params.id, 10);
      const addon = await Service.getAddonById(id);
      if (!addon) return res.status(404).json({ error: 'Addon not found' });
      res.json(addon);
    } catch (err) {
      next(err);
    }
  },

  /**
   * POST /api/addons
   * Create a new addon
   * Body: code, name, description, price, type, active, sortOrder
   */
  async createAddon(req, res, next) {
    try {
      const { code, name, description, price, type, active, sortOrder } = req.body;

      if (!code || !name || price === undefined) {
        return next(badRequest('Code, name, and price are required'));
      }

      const existing = await Service.getAddonByCode(code);
      if (existing) return next(badRequest('Addon code already exists'));

      const addon = await Service.createAddon({
        code,
        name,
        description,
        price,
        type: type || 'flat',
        active: active !== false,
        sortOrder: sortOrder || 0,
      });
      res.status(201).json(addon);
    } catch (err) {
      next(err);
    }
  },

  /**
   * PATCH /api/addons/:id
   * Update addon
   */
  async updateAddon(req, res, next) {
    try {
      const id = parseInt(req.params.id, 10);
      const updates = req.body;
      const addon = await Service.updateAddon(id, updates);
      if (!addon) return res.status(404).json({ error: 'Addon not found' });
      res.json(addon);
    } catch (err) {
      next(err);
    }
  },

  /**
   * PATCH /api/addons/:id/deactivate
   * Deactivate addon (soft delete)
   */
  async deactivateAddon(req, res, next) {
    try {
      const id = parseInt(req.params.id, 10);
      const addon = await Service.deactivateAddon(id);
      if (!addon) return res.status(404).json({ error: 'Addon not found' });
      res.json(addon);
    } catch (err) {
      next(err);
    }
  },
};