const jwt = require('jsonwebtoken');
const env = require('../config/env');
const prisma = require('../config/db');
const { unauthorized, forbidden } = require('../utils/errors');

async function authenticate(req, res, next) {
  try {
    const [scheme, token] = (req.headers.authorization || '').split(' ');
    if (scheme !== 'Bearer' || !token) throw unauthorized('UNAUTHENTICATED', 'Authentication required');
    let payload;
    try {
      payload = jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'] });
    } catch {
      throw unauthorized('INVALID_TOKEN', 'Invalid or expired token');
    }
    const user = await prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user) throw unauthorized('INVALID_TOKEN', 'Invalid or expired token');
    req.user = { id: user.id, role: user.role, email: user.email };
    next();
  } catch (e) {
    next(e);
  }
}

// Role comes from the database record, never from a token claim.
const requireRole = (...roles) => (req, res, next) =>
  roles.includes(req.user && req.user.role)
    ? next()
    : next(forbidden('FORBIDDEN', 'You do not have access to this resource'));

module.exports = { authenticate, requireRole };
