/**
 * LabadaKo Backend Server Entry Point
 * Express 5 + MySQL REST API for Laundry Shop Order Management
 */
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const session = require('express-session');
const path = require('path');
const { testConnection, ensureXenditPaymentSchema, ensureDeliverySchema, ensureAddressSchema } = require('./config/database');
const { createApiRouter } = require('./routes');
const { errorHandler, notFound } = require('./middleware/errorHandler');

const PORT = process.env.PORT || 3000;
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5173';
const SESSION_SECRET = process.env.SESSION_SECRET || 'dev-secret-change-in-production';

// In production the default secret would make sessions forgeable — refuse to boot.
if (
  process.env.NODE_ENV === 'production' &&
  (SESSION_SECRET === 'dev-secret-change-in-production' || SESSION_SECRET.length < 32)
) {
  console.error('SESSION_SECRET must be set to a random value of at least 32 characters in production.');
  process.exit(1);
}

/**
 * Create and configure Express application
 * @returns {Promise<express.Application>}
 */
async function createApp() {
  const app = express();

  // Middleware
  app.use(cors({
    origin: FRONTEND_URL,
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  }));

  app.use(cookieParser());
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  // Session middleware (memory store for MVP, use Redis/DB in production)
  app.use(session({
    name: 'labadako.sid',
    secret: SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production', // HTTPS only in production
      sameSite: 'lax',
      maxAge: 1000 * 60 * 60 * 8, // 8 hours
    },
  }));

  // Trust the single reverse-proxy hop (Railway) so req.ip — used by rate
  // limiting — is the real client, without trusting spoofable headers beyond it.
  app.set('trust proxy', 1);

  // API routes
  app.use('/api', createApiRouter());

  // Health check endpoint
  app.get('/health', (req, res) => {
    res.json({
      ok: true,
      timestamp: new Date().toISOString(),
      service: 'LabadaKo API',
      version: '1.0.0'
    });
  });

  // Serve static files in production (if frontend built)
  if (process.env.NODE_ENV === 'production') {
    const frontendPath = path.join(__dirname, '..', '..', 'frontend', 'dist');
    app.use(express.static(frontendPath));

    // SPA fallback - serve index.html for non-API routes
    // Express 5 (path-to-regexp v8) requires a named wildcard: '/*splat', not '*'.
    app.get('/*splat', (req, res, next) => {
      if (req.path.startsWith('/api')) {
        return next();
      }
      res.sendFile(path.join(frontendPath, 'index.html'));
    });
  }

  // 404 handler for unknown API routes (handled by API router)
  // app.use('/api/*', notFound); // Express 5 doesn't support * wildcard

  // Global error handler (must be last)
  app.use(errorHandler);

  return app;
}

/**
 * Start the server
 */
async function start() {
  try {
    // Test database connection
    const dbConnected = await testConnection();
    if (!dbConnected) {
      console.error('Failed to connect to database. Please check your .env configuration.');
      process.exit(1);
    }

    // Apply Xendit schema if missing (deployed DBs predate the feature and
    // PaaS deploys don't run migrate scripts). Non-fatal: the rest of the
    // app keeps serving; only QR payment endpoints would 500 without it.
    try {
      await ensureXenditPaymentSchema();
    } catch (schemaError) {
      console.error('✗ Xendit payment schema check failed (QR payments unavailable):', schemaError.message);
    }

    // Apply pickup & delivery schema if missing (idempotent, non-fatal).
    try {
      await ensureDeliverySchema();
    } catch (schemaError) {
      console.error('✗ Pickup & delivery schema check failed (delivery unavailable):', schemaError.message);
    }

    // Apply address directory columns if missing (idempotent, non-fatal).
    try {
      await ensureAddressSchema();
    } catch (schemaError) {
      console.error('✗ Address schema check failed (address directory features unavailable):', schemaError.message);
    }

    // Create and start app
    const app = await createApp();

    const server = app.listen(PORT, () => {
      console.log(`
╔══════════════════════════════════════════════════════════════╗
║  LabadaKo Laundry POS API Server                            ║
║  Running on http://localhost:${PORT}                            ║
║  Environment: ${process.env.NODE_ENV || 'development'}                                      ║
║  Health: http://localhost:${PORT}/health                        ║
║  API Base: http://localhost:${PORT}/api                         ║
╚══════════════════════════════════════════════════════════════╝
      `);
    });

    // Graceful shutdown
    const shutdown = async (signal) => {
      console.log(`\nReceived ${signal}. Shutting down gracefully...`);
      server.close(async () => {
        console.log('HTTP server closed.');
        const { close } = require('./config/database');
        await close();
        console.log('Database connections closed.');
        process.exit(0);
      });

      // Force close after 10 seconds
      setTimeout(() => {
        console.error('Forced shutdown after timeout');
        process.exit(1);
      }, 10000);
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));

  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

// Start if run directly
if (require.main === module) {
  start();
}

module.exports = { createApp, start };