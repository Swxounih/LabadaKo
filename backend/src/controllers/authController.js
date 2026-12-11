/**
 * Auth Controller
 * Handles login, logout, and current user endpoints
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
};