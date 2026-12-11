/**
 * Authentication Middleware
 * Session-based auth with role/permission checks
 */
const User = require('../models/User');
const { badRequest } = require('./errorHandler');

/**
 * requireAuth - Ensure user is authenticated
 * Attaches req.user with full user object including role
 */
async function requireAuth(req, res, next) {
  try {
    // Session-based: userId stored in session
    const userId = req.session?.userId;
    if (!userId) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const user = await User.findById(userId);
    if (!user) {
      // Session exists but user not found - destroy session
      req.session.destroy(() => {});
      return res.status(401).json({ error: 'Authentication required' });
    }

    if (!user.active) {
      req.session.destroy(() => {});
      return res.status(401).json({ error: 'Account deactivated' });
    }

    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

/**
 * requireRole - Ensure user has one of the specified roles
 * Must be used after requireAuth
 * @param {...string} roles - Role names (e.g., 'OWNER', 'EMPLOYEE')
 */
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    if (!roles.includes(req.user.roleName)) {
      return res.status(403).json({
        error: `You do not have permission for this action. Required role: ${roles.join(' or ')}`
      });
    }

    next();
  };
}

/**
 * requirePermission - Ensure user has a specific permission
 * Must be used after requireAuth
 * @param {string} permission - Permission name (e.g., 'orders:create')
 */
function requirePermission(permission) {
  return async (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const hasPerm = await User.hasPermission(req.user.id, permission);
    if (!hasPerm) {
      return res.status(403).json({
        error: `You do not have permission for this action. Required: ${permission}`
      });
    }

    next();
  };
}

/**
 * optionalAuth - Attach user if authenticated, but don't require it
 * Useful for public endpoints that behave differently for authenticated users
 */
async function optionalAuth(req, res, next) {
  try {
    const userId = req.session?.userId;
    if (userId) {
      const user = await User.findById(userId);
      if (user && user.active) {
        req.user = user;
      }
    }
    next();
  } catch (err) {
    next(err);
  }
}

module.exports = {
  requireAuth,
  requireRole,
  requirePermission,
  optionalAuth,
};