/**
 * Rate limiting for public, abuse-prone endpoints.
 * Requires `trust proxy` to be set on the Express app (see server.js) so
 * req.ip reflects the original client behind Railway's proxy.
 */
const { rateLimit } = require('express-rate-limit');

function jsonTooMany(message) {
  return (req, res) => {
    res.status(429).json({ error: message });
  };
}

// Failed logins only: successful sign-ins don't count toward the limit,
// so staff behind a shared shop IP aren't locked out by normal use.
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 15,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: jsonTooMany('Too many failed login attempts. Please wait a few minutes and try again.'),
});

// Public claim-number lookup: generous for real customers, slows enumeration.
const trackLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: jsonTooMany('Too many tracking requests. Please wait a moment and try again.'),
});

module.exports = { loginLimiter, trackLimiter };
