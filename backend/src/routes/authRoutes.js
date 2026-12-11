/**
 * Auth Routes
 * Public authentication endpoints
 */
const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const { requireJsonObject, requireFields } = require('../middleware/validate');

router.post(
  '/login',
  requireJsonObject,
  requireFields('username', 'password'),
  authController.login
);

router.post('/logout', authController.logout);

router.get('/me', authController.me);

module.exports = router;