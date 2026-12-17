/**
 * Employee Controller
 * Handles employee (user) management endpoints
 */
const User = require('../models/User');
const { badRequest, notFound } = require('../middleware/errorHandler');

module.exports = {
  /**
   * GET /api/employees
   * List employees with search and pagination
   * Query params: q, page, limit, roleId, active
   */
  async list(req, res, next) {
    try {
      const { q, page, limit, roleId, active } = req.query;
      const result = await User.listUsers({
        q,
        page: page ? parseInt(page, 10) : 1,
        limit: limit ? parseInt(limit, 10) : 50,
        roleId: roleId ? parseInt(roleId, 10) : undefined,
        active: active !== undefined ? active === 'true' : undefined,
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  /**
   * GET /api/employees/:id
   * Get employee detail
   */
  async detail(req, res, next) {
    try {
      const id = req.params.idNum;
      const user = await User.findById(id);
      if (!user) return res.status(404).json({ error: 'Employee not found' });
      res.json(user);
    } catch (err) {
      next(err);
    }
  },

  /**
   * POST /api/employees
   * Create a new employee
   * Body: username, password, givenName, middleName, surname, roleId, active
   */
  async create(req, res, next) {
    try {
      const { username, password, givenName, middleName, surname, phone, roleId, active } = req.body;

      if (!username || !password || !givenName || !surname) {
        return next(badRequest('Username, password, given name, and surname are required'));
      }

      const existing = await User.findByUsername(username);
      if (existing) return next(badRequest('Username already exists'));

      const user = await User.createUser({
        username,
        password,
        givenName,
        middleName,
        surname,
        phone: phone ? String(phone).trim().slice(0, 20) : null,
        roleId: roleId || 2,
        active: active !== false,
      });
      res.status(201).json(user);
    } catch (err) {
      next(err);
    }
  },

  /**
   * PATCH /api/employees/:id
   * Update employee (not password)
   */
  async update(req, res, next) {
    try {
      const id = req.params.idNum;
      const updates = req.body;
      // Don't allow password change through this endpoint
      delete updates.password;
      delete updates.passwordHash;
      const user = await User.updateUser(id, updates);
      if (!user) return res.status(404).json({ error: 'Employee not found' });
      res.json(user);
    } catch (err) {
      next(err);
    }
  },

  /**
   * PATCH /api/employees/:id/password
   * Change employee password
   * Body: newPassword
   */
  async changePassword(req, res, next) {
    try {
      const id = req.params.idNum;
      const { newPassword } = req.body;
      if (!newPassword) return next(badRequest('New password is required'));
      if (newPassword.length < 8) return next(badRequest('Password must be at least 8 characters'));
      await User.changePassword(id, newPassword);
      res.json({ success: true });
    } catch (err) {
      next(err);
    }
  },

  /**
   * GET /api/employees/roles/list
   * Get all roles
   */
  async getRoles(req, res, next) {
    try {
      const roles = await User.getRoles();
      res.json(roles);
    } catch (err) {
      next(err);
    }
  },

  /**
   * GET /api/employees/permissions/list
   * Get all permissions grouped by category
   */
  async getPermissions(req, res, next) {
    try {
      const permissions = await User.getPermissions();
      res.json(permissions);
    } catch (err) {
      next(err);
    }
  },

  /**
   * GET /api/employees/roles/:roleId/permissions
   * Get permissions for a specific role
   */
  async getRolePermissions(req, res, next) {
    try {
      const roleId = parseInt(req.params.roleId, 10);
      const permissions = await User.getRolePermissions(roleId);
      res.json(permissions);
    } catch (err) {
      next(err);
    }
  },

  /**
   * POST /api/employees/roles/:roleId/permissions
   * Set permissions for a role (replaces all)
   * Body: permissionIds (array)
   */
  async setRolePermissions(req, res, next) {
    try {
      const roleId = parseInt(req.params.roleId, 10);
      const { permissionIds = [] } = req.body;
      const permissions = await User.setRolePermissions(roleId, permissionIds);
      res.json(permissions);
    } catch (err) {
      next(err);
    }
  },
};