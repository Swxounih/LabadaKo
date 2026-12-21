/**
 * Customer Controller
 * Handles customer management endpoints
 */
const Customer = require('../models/Customer');
const { badRequest } = require('../middleware/errorHandler');
const { buildAddressFromComponents } = require('../services/addressService');
const { ADDRESS_MAX_LENGTH } = require('../utils/address');

/**
 * Normalize address payload: structured PSGC components win and are composed
 * server-side into `address`; otherwise a legacy free-text `address` is kept.
 */
async function applyAddressPayload(payload) {
  const next = { ...(payload || {}) };
  if (Object.prototype.hasOwnProperty.call(next, 'addressComponents')) {
    if (next.addressComponents === null) {
      next.addressComponents = null;
    } else {
      const built = await buildAddressFromComponents(next.addressComponents);
      if (built) {
        next.address = built.address;
        next.addressComponents = built.addressComponents;
      } else {
        next.addressComponents = null;
      }
    }
  }
  if (next.address !== undefined && next.address !== null) {
    next.address = String(next.address);
    if (next.address.length > ADDRESS_MAX_LENGTH) throw badRequest('Address is too long');
  }
  return next;
}

module.exports = {
  /**
   * GET /api/customers
   * List customers with search and pagination
   * Query params: q, page, limit
   */
  async list(req, res, next) {
    try {
      const { q, page, limit } = req.query;
      const result = await Customer.search({
        q,
        page: page ? parseInt(page, 10) : 1,
        limit: limit ? parseInt(limit, 10) : 50,
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  /**
   * GET /api/customers/:id
   * Get customer detail with stats
   */
  async detail(req, res, next) {
    try {
      const id = req.params.idNum;
      const customer = await Customer.findById(id);
      if (!customer) return res.status(404).json({ error: 'Customer not found' });
      const stats = await Customer.getCustomerStats(id);
      res.json({ ...customer, stats });
    } catch (err) {
      next(err);
    }
  },

  /**
   * POST /api/customers
   * Create a new customer
   * Body: givenName, middleName, surname, phone, email, address, notes
   */
  async create(req, res, next) {
    try {
      const body = await applyAddressPayload(req.body);
      const { givenName, middleName, surname, phone, email, address, addressComponents, notes } = body;

      if (!givenName || !surname) {
        return next(badRequest('Given name and surname are required'));
      }

      const customer = await Customer.createCustomer({
        givenName,
        middleName,
        surname,
        phone,
        email,
        address,
        addressComponents,
        notes,
      });
      res.status(201).json(customer);
    } catch (err) {
      next(err);
    }
  },

  /**
   * PATCH /api/customers/:id
   * Update customer
   */
  async update(req, res, next) {
    try {
      const id = req.params.idNum;
      const updates = await applyAddressPayload(req.body);
      const customer = await Customer.updateCustomer(id, updates);
      if (!customer) return res.status(404).json({ error: 'Customer not found' });
      res.json(customer);
    } catch (err) {
      next(err);
    }
  },

  /**
   * GET /api/customers/search/phone/:phone
   * Find customer by phone (for quick lookup during order intake)
   */
  async findByPhone(req, res, next) {
    try {
      const phone = req.params.phone;
      const customer = await Customer.findByPhone(phone);
      if (!customer) return res.status(404).json({ error: 'Customer not found' });
      res.json(customer);
    } catch (err) {
      next(err);
    }
  },
};