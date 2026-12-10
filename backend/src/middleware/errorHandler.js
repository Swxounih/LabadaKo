/**
 * Error Handling Middleware
 * Centralized error handling for consistent JSON error responses
 */

// Custom application error class
class AppError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}

// Predefined error creators
const badRequest = (message) => new AppError(message, 400);
const notFound = (message) => new AppError(message, 404);
const unauthorized = (message) => new AppError(message, 401);
const forbidden = (message) => new AppError(message, 403);
const conflict = (message) => new AppError(message, 409);
const internal = (message) => new AppError(message, 500);

/**
 * 404 handler for unknown routes
 */
function notFoundHandler(req, res) {
  res.status(404).json({
    error: 'Not found',
    path: req.originalUrl,
    method: req.method
  });
}

/**
 * Global error handler middleware
 * Must be registered last (after all routes)
 */
function errorHandler(err, req, res, next) {
  // Log unexpected errors
  if (err.statusCode >= 500 || !err.isOperational) {
    console.error('Error:', {
      message: err.message,
      stack: err.stack,
      path: req.originalUrl,
      method: req.method,
      body: req.body,
      params: req.params,
      query: req.query,
    });
  }

  // Known operational errors
  if (err.isOperational) {
    return res.status(err.statusCode).json({
      error: err.message
    });
  }

  // Database errors
  if (err.code === 'ER_DUP_ENTRY') {
    return res.status(409).json({
      error: 'Duplicate entry. This record already exists.'
    });
  }

  if (err.code === 'ER_NO_REFERENCED_ROW_2' || err.code === 'ER_ROW_IS_REFERENCED_2') {
    return res.status(400).json({
      error: 'Referenced record does not exist or is still in use.'
    });
  }

  if (err.code === 'ER_DATA_TOO_LONG') {
    return res.status(400).json({
      error: 'Input data exceeds maximum allowed length.'
    });
  }

  // Validation errors (from express-validator or similar)
  if (err.name === 'ValidationError' || err.errors) {
    const messages = err.errors
      ? Object.values(err.errors).map(e => e.message).join(', ')
      : err.message;
    return res.status(400).json({
      error: messages
    });
  }

  // JSON parse errors
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({
      error: 'Invalid JSON in request body'
    });
  }

  // Unknown errors - don't leak details in production
  const message = process.env.NODE_ENV === 'production'
    ? 'Internal server error'
    : err.message;

  res.status(500).json({
    error: message
  });
}

module.exports = {
  AppError,
  badRequest,
  notFound,
  unauthorized,
  forbidden,
  conflict,
  internal,
  notFoundHandler,
  errorHandler,
};