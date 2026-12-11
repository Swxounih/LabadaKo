/**
 * Auth Routes
 * Public authentication endpoints
 */
const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const { requireJsonObject, requireFields } = require('../middleware/validate');
const { requireAuth } = require('../middleware/auth');
const { loginLimiter } = require('../middleware/rateLimit');

router.post(
  '/login',
  loginLimiter,
  requireJsonObject,
  requireFields('username', 'password'),
  authController.login
);

router.post('/logout', authController.logout);

router.get('/me', authController.me);

// Self-service profile (any authenticated role; identity comes from the session)
router.patch('/me', requireAuth, requireJsonObject, authController.updateMe);
router.post(
  '/change-password',
  requireAuth,
  requireJsonObject,
  requireFields('currentPassword', 'newPassword'),
  authController.changePassword
);

module.exports = router;