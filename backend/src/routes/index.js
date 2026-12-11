/**
 * Main API Router v2
 * Mounts all API route modules with auth protection
 */
const express = require('express');
const { requireAuth } = require('../middleware/auth');
const authRoutes = require('./authRoutes');
const catalogRoutes = require('./catalogRoutes');
const orderRoutes = require('./orderRoutes');
const trackRoutes = require('./trackRoutes');
const reportRoutes = require('./reportRoutes');
const { notFoundHandler } = require('../middleware/errorHandler');

function createApiRouter() {
  const router = express.Router();

  // Public routes (no auth required)
  router.use('/', catalogRoutes);        // GET /api/services, POST /api/quote, POST /api/change
  router.use('/track', trackRoutes);     // GET /api/track/:claimNo
  router.use('/auth', authRoutes);       // POST /api/auth/login, POST /api/auth/logout, GET /api/auth/me

  // Protected routes (require authentication)
  const protectedRouter = express.Router();
  protectedRouter.use(requireAuth);

  // Staff routes - all authenticated users
  protectedRouter.use('/orders', orderRoutes);    // /api/orders/*

  // Owner-only routes (reports)
  // protectedRouter.use('/reports', requireRole('OWNER'), reportRoutes);
  // For now, allow all authenticated users to view reports
  protectedRouter.use('/reports', reportRoutes);  // /api/reports/*

  router.use('/', protectedRouter);

  // 404 for unknown API routes
  router.use((req, res) => notFoundHandler(req, res));

  return router;
}

module.exports = { createApiRouter };