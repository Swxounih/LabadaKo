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
const customerRoutes = require('./customerRoutes');
const employeeRoutes = require('./employeeRoutes');
const serviceRoutes = require('./serviceRoutes');
const settingsRoutes = require('./settingsRoutes');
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
  protectedRouter.use('/orders', orderRoutes);       // /api/orders/*
  protectedRouter.use('/customers', customerRoutes); // /api/customers/*
  protectedRouter.use('/reports', reportRoutes);     // /api/reports/*

  // Owner-only routes (employee management, services, settings)
  // protectedRouter.use('/employees', requireRole('OWNER'), employeeRoutes);
  // protectedRouter.use('/services', requireRole('OWNER'), serviceRoutes);
  // protectedRouter.use('/settings', requireRole('OWNER'), settingsRoutes);
  // For now, allow all authenticated users
  protectedRouter.use('/employees', employeeRoutes); // /api/employees/*
  protectedRouter.use('/services', serviceRoutes);   // /api/services/*, /api/addons/*
  protectedRouter.use('/settings', settingsRoutes);  // /api/settings/*

  router.use('/', protectedRouter);

  // 404 for unknown API routes
  router.use((req, res) => notFoundHandler(req, res));

  return router;
}

module.exports = { createApiRouter };