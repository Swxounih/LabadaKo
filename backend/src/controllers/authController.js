/**
 * Auth Controller
 * Handles login, logout, current user, and self-service profile endpoints
 */
const User = require('../models/User');
const { badRequest } = require('../middleware/errorHandler');

module.exports = {
  /**
   * POST /api/auth/login
   * Login with username and password
   * Body: { username, password }
   * Returns: { user, permissions }
   */
  async login(req, res, next) {
    try {
      const { username, password } = req.body;

      if (!username || !password) {
        return next(badRequest('Username and password are required'));
      }

      const user = await User.findByUsernameWithHash(username);
      if (!user) {
        // Generic error - don't reveal if username exists
        return res.status(401).json({ error: 'Invalid username or password' });
      }

      const valid = await User.verifyPassword(password, user.passwordHash);
      if (!valid) {
        return res.status(401).json({ error: 'Invalid username or password' });
      }

      if (!user.active) {
        return res.status(401).json({ error: 'Account deactivated' });
      }

      // Create session
      req.session.userId = user.id;
      req.session.role = user.roleName;

      // Update last login
      await User.updateLastLogin(user.id);

      // Get permissions
      const permissions = await User.getUserPermissions(user.id);

      // Return user without password hash
      const { passwordHash, ...safeUser } = user;
      res.json({ user: safeUser, permissions });
    } catch (err) {
      next(err);
    }
  },

  /**
   * POST /api/auth/logout
   * Destroy session
   */
  logout(req, res, next) {
    try {
      req.session.destroy((err) => {
        if (err) return next(err);
        res.clearCookie('connect.sid'); // default express-session cookie name
        res.json({ success: true });
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * GET /api/auth/me
   * Get current authenticated user
   */
  async me(req, res, next) {
    try {
      const userId = req.session?.userId;
      if (!userId) {
        return res.status(401).json({ error: 'Not authenticated' });
      }

      const user = await User.findById(userId);
      if (!user || !user.active) {
        req.session.destroy(() => {});
        return res.status(401).json({ error: 'Not authenticated' });
      }

      const permissions = await User.getUserPermissions(user.id);
      res.json({ user, permissions });
    } catch (err) {
      next(err);
    }
  },

  /**
   * PATCH /api/auth/me
   * Update the signed-in user's own name fields only.
   * Role/active/username in the body are deliberately ignored (no self-promotion).
   */
  async updateMe(req, res, next) {
    try {
      const userId = req.user?.id || req.session?.userId;
      if (!userId) {
        return res.status(401).json({ error: 'Not authenticated' });
      }

      const { givenName, middleName, surname, phone } = req.body;
      const updates = {};

      if (phone !== undefined) {
        const cleaned = String(phone || '').replace(/\s+/g, '').slice(0, 20);
        updates.phone = cleaned || null;
      }
      if (givenName !== undefined) {
        if (!String(givenName).trim()) return next(badRequest('Given name is required'));
        updates.givenName = String(givenName).trim();
      }
      if (surname !== undefined) {
        if (!String(surname).trim()) return next(badRequest('Surname is required'));
        updates.surname = String(surname).trim();
      }
      if (middleName !== undefined) {
        updates.middleName = middleName ? String(middleName).trim() || null : null;
      }

      const user = await User.updateUser(userId, updates);
      if (!user || !user.active) {
        return res.status(401).json({ error: 'Not authenticated' });
      }

      const permissions = await User.getUserPermissions(user.id);
      res.json({ user, permissions });
    } catch (err) {
      next(err);
    }
  },

  /**
   * POST /api/auth/change-password
   * Change the signed-in user's own password (current password required).
   * Staff who forgot their password are reset by the OWNER via
   * PATCH /api/employees/:id/password — there is no self-service recovery.
   */
  async changePassword(req, res, next) {
    try {
      const userId = req.user?.id || req.session?.userId;
      if (!userId) {
        return res.status(401).json({ error: 'Not authenticated' });
      }

      const { currentPassword, newPassword } = req.body;
      if (!currentPassword || !newPassword) {
        return next(badRequest('Current password and new password are required'));
      }
      if (newPassword.length < 8) {
        return next(badRequest('Password must be at least 8 characters'));
      }
      if (newPassword === currentPassword) {
        return next(badRequest('New password must be different from the current password'));
      }

      const withHash = await User.findByUsernameWithHash(req.user.username);
      if (!withHash) {
        return res.status(401).json({ error: 'Not authenticated' });
      }
      const valid = await User.verifyPassword(currentPassword, withHash.passwordHash);
      if (!valid) {
        return next(badRequest('Current password is incorrect'));
      }

      await User.changePassword(userId, newPassword);

      // Rotate the session id while keeping the user signed in
      req.session.regenerate((err) => {
        if (err) return next(err);
        req.session.userId = userId;
        req.session.role = req.user.roleName;
        res.json({ success: true });
      });
    } catch (err) {
      next(err);
    }
  },
};