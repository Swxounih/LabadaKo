/**
 * Validation Middleware
 * Input validation for request bodies and parameters
 */
const { badRequest } = require('./errorHandler');

/**
 * Middleware: Require JSON object body
 * Rejects arrays, primitives, null, undefined, or missing body
 */
function requireJsonObject(req, res, next) {
  const body = req.body;

  if (body === undefined || body === null) {
    return next(badRequest('Request body is required'));
  }

  if (typeof body !== 'object' || Array.isArray(body)) {
    return next(badRequest('Request body must be a JSON object'));
  }

  next();
}

/**
 * Middleware: Validate required fields in body
 * @param {...string} fields - Required field names
 */
function requireFields(...fields) {
  return (req, res, next) => {
    const missing = fields.filter(field => {
      const value = req.body[field];
      return value === undefined || value === null || value === '';
    });

    if (missing.length > 0) {
      return next(badRequest(`Missing required fields: ${missing.join(', ')}`));
    }

    next();
  };
}

/**
 * Middleware: Validate UUID or numeric ID parameter
 * @param {string} paramName - Parameter name (default: 'id')
 */
function validateId(paramName = 'id') {
  return (req, res, next) => {
    const value = req.params[paramName];

    if (!value) {
      return next(badRequest(`${paramName} parameter is required`));
    }

    // Accept numeric IDs
    const numId = parseInt(value, 10);
    if (isNaN(numId) || numId <= 0) {
      return next(badRequest(`Invalid ${paramName}`));
    }

    // Attach parsed ID to request for convenience
    req.params[`${paramName}Num`] = numId;
    next();
  };
}

/**
 * Middleware: Validate claim number format
 * Expected format: LS-YYYYMMDD-NNNN
 */
function validateClaimNo(paramName = 'claimNo') {
  return (req, res, next) => {
    const value = req.params[paramName];

    if (!value) {
      return next(badRequest('Claim number is required'));
    }

    // Basic format validation
    const claimNoPattern = /^LS-\d{8}-\d{4}$/i;
    if (!claimNoPattern.test(value)) {
      return next(badRequest('Invalid claim number format. Expected: LS-YYYYMMDD-NNNN'));
    }

    // Normalize to uppercase
    req.params[paramName] = value.toUpperCase();
    next();
  };
}

/**
 * Middleware: Validate query parameters for order listing
 */
function validateOrderFilters(req, res, next) {
  const { status, service, serviceId, paid, rush, sort, page, limit, from, to } = req.query;

  // Validate status if provided. 'active' (all unclaimed statuses) and
  // 'all' (no status filter) are list scopes handled by the order model.
  if (status) {
    const validStatuses = ['received', 'washing', 'ready', 'claimed', 'active', 'all'];
    if (!validStatuses.includes(status)) {
      return next(badRequest(`Invalid status. Must be one of: ${validStatuses.join(', ')}`));
    }
  }

  if (service) {
    const validServices = ['wash_only', 'wash_dry', 'wash_dry_fold', 'dry_clean', 'ironing'];
    if (!validServices.includes(service)) {
      return next(badRequest(`Invalid service. Must be one of: ${validServices.join(', ')}`));
    }
  }

  if (serviceId !== undefined && (!/^\d+$/.test(serviceId) || parseInt(serviceId, 10) < 1)) {
    return next(badRequest('serviceId must be a positive integer'));
  }

  if (paid !== undefined && !['paid', 'unpaid'].includes(paid)) {
    return next(badRequest('paid must be "paid" or "unpaid"'));
  }

  if (rush !== undefined && !['1', '0', 'true', 'false'].includes(rush)) {
    return next(badRequest('rush must be a boolean value'));
  }

  // 'total' stays accepted for legacy links; the model now falls back to
  // newest for it (the highest-total sort was retired in favour of Reports).
  if (sort !== undefined && !['priority', 'newest', 'oldest', 'waiting', 'total'].includes(sort)) {
    return next(badRequest('sort must be priority, newest, oldest or waiting'));
  }

  // Optional inclusive creation-date range (YYYY-MM-DD)
  const datePattern = /^\d{4}-\d{2}-\d{2}$/;
  if (from !== undefined && !datePattern.test(from)) {
    return next(badRequest('from must be a date in YYYY-MM-DD format'));
  }
  if (to !== undefined && !datePattern.test(to)) {
    return next(badRequest('to must be a date in YYYY-MM-DD format'));
  }

  // Validate pagination
  if (page !== undefined) {
    const pageNum = parseInt(page, 10);
    if (isNaN(pageNum) || pageNum < 1) {
      return next(badRequest('Page must be a positive integer'));
    }
  }

  if (limit !== undefined) {
    const limitNum = parseInt(limit, 10);
    if (isNaN(limitNum) || limitNum < 1 || limitNum > 100) {
      return next(badRequest('Limit must be between 1 and 100'));
    }
  }

  next();
}

/**
 * Middleware: Validate report date parameter
 */
function validateReportDate(req, res, next) {
  const { date } = req.query;

  if (date) {
    // Validate YYYY-MM-DD format
    const datePattern = /^\d{4}-\d{2}-\d{2}$/;
    if (!datePattern.test(date)) {
      return next(badRequest('Date must be in YYYY-MM-DD format'));
    }

    // Validate it's a valid date
    const dateObj = new Date(date + 'T00:00:00');
    if (isNaN(dateObj.getTime())) {
      return next(badRequest('Invalid date'));
    }
  }

  next();
}

/**
 * Middleware: Validate minDays parameter for unclaimed report
 */
function validateMinDays(req, res, next) {
  const { minDays } = req.query;

  if (minDays !== undefined) {
    const days = parseInt(minDays, 10);
    if (isNaN(days) || days < 0) {
      return next(badRequest('minDays must be a non-negative integer'));
    }
  }

  next();
}

module.exports = {
  requireJsonObject,
  requireFields,
  validateId,
  validateClaimNo,
  validateOrderFilters,
  validateReportDate,
  validateMinDays,
};