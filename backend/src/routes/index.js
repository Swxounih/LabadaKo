/**
 * Main API Router
 * Mounts all API route modules
 */
const express = require('express');
const catalogRoutes = require('./catalogRoutes');
const orderRoutes = require('./orderRoutes');
const trackRoutes = require('./trackRoutes');
const reportRoutes = require('./reportRoutes');
const { notFoundHandler } = require('../middleware/errorHandler');

function createApiRouter() {
  const router = express.Router();

  // Mount route modules
  router.use('/', catalogRoutes);        // /api/services, /api/quote, /api/change
  router.use('/orders', orderRoutes);    // /api/orders/*
  router.use('/track', trackRoutes);     // /api/track/*
  router.use('/reports', reportRoutes);  // /api/reports/*

  // 404 for unknown API routes
  router.use((req, res) => notFoundHandler(req, res));

  return router;
}

module.exports = { createApiRouter };