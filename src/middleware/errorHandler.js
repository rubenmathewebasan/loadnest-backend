const { ZodError } = require('zod');
const { AppError } = require('../utils/errors');

const notFoundHandler = (req, res) =>
  res.status(404).json({ success: false, error: { code: 'ROUTE_NOT_FOUND', message: 'Route not found' }, requestId: req.id });

// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
  let status = 500, code = 'INTERNAL_ERROR', message = 'Something went wrong', details;
  if (err instanceof AppError) ({ status, code, message, details } = err);
  else if (err instanceof ZodError) {
    status = 422; code = 'VALIDATION_ERROR'; message = 'Invalid input';
    details = err.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
  } else if (err.type === 'entity.parse.failed') {
    status = 400; code = 'MALFORMED_JSON'; message = 'Malformed JSON body';
  } else if (err.code === 'P2002') {
    status = 409; code = 'DUPLICATE_RESOURCE'; message = 'Resource already exists';
  } else if (err.code === 'P2025') {
    status = 404; code = 'NOT_FOUND'; message = 'Resource not found';
  }
  if (status === 500) console.error(JSON.stringify({ requestId: req.id, error: err.message, stack: err.stack }));
  res.status(status).json({ success: false, error: { code, message, ...(details ? { details } : {}) }, requestId: req.id });
};
module.exports = { notFoundHandler, errorHandler };
