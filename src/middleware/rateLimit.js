const rateLimit = require('express-rate-limit');
const limited = (code) => (req, res) =>
  res.status(429).json({ success: false, error: { code, message: 'Too many requests, slow down' }, requestId: req.id });

module.exports = {
  authLimiter: rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false, handler: limited('RATE_LIMITED') }),
  // Mounted after authenticate, so it is keyed per user.
  aiLimiter: rateLimit({
    windowMs: 60 * 1000, limit: 8, standardHeaders: true, legacyHeaders: false,
    keyGenerator: (req) => req.user.id, handler: limited('AI_RATE_LIMITED'),
  }),
};
