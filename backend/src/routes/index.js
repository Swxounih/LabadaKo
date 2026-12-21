/**
 * Main API Router v2
 * Mounts all API route modules with auth protection
 */
const express = require('express');
const { requireAuth, requireRole } = require('../middleware/auth');
const authRoutes = require('./authRoutes');
const catalogRoutes = require('./catalogRoutes');
const orderRoutes = require('./orderRoutes');
const trackRoutes = require('./trackRoutes');
const reportRoutes = require('./reportRoutes');
const customerRoutes = require('./customerRoutes');
const employeeRoutes = require('./employeeRoutes');
const serviceRoutes = require('./serviceRoutes');
const settingsRoutes = require('./settingsRoutes');
const deliveryRoutes = require('./deliveryRoutes');
const webhookRoutes = require('./webhookRoutes');
const geoRoutes = require('./geoRoutes');
const { notFoundHandler } = require('../middleware/errorHandler');

function createApiRouter() {
  const router = express.Router();

  // Public routes (no auth required)
  router.use('/', catalogRoutes);        // GET /api/services, POST /api/quote, POST /api/change
  router.use('/track', trackRoutes);     // GET /api/track/:claimNo
  router.use('/auth', authRoutes);       // POST /api/auth/login, POST /api/auth/logout, GET /api/auth/me
  router.use('/webhooks', webhookRoutes); // POST /api/webhooks/xendit (token-verified, no session)

  // Protected routes (require authentication)
  const protectedRouter = express.Router();
  protectedRouter.use(requireAuth);

  // Staff routes - all authenticated users
  protectedRouter.use('/orders', orderRoutes);       // /api/orders/*
  protectedRouter.use('/customers', customerRoutes); // /api/customers/*
  protectedRouter.use('/reports', reportRoutes);     // /api/reports/*
  protectedRouter.use('/deliveries', deliveryRoutes); // /api/deliveries/*
  protectedRouter.use('/geo', geoRoutes);             // /api/geo/* (PSGC address directory)

  // Owner-only routes: employee management and business settings.
  // (Services/add-ons management stays available to all authenticated staff,
  // matching the sidebar; reports remain all-staff pending a business decision.)
  protectedRouter.use('/employees', requireRole('OWNER'), employeeRoutes); // /api/employees/*
  protectedRouter.use('/settings', requireRole('OWNER'), settingsRoutes);  // /api/settings/*
  protectedRouter.use('/services', serviceRoutes);   // /api/services/*, /api/addons/*

  router.use('/', protectedRouter);

  // 404 for unknown API routes
  router.use((req, res) => notFoundHandler(req, res));

  return router;
}

module.exports = { createApiRouter };