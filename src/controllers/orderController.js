const prisma = require('../config/db');
const checkoutService = require('../services/checkoutService');
const orderService = require('../services/orderService');
const paymentService = require('../services/paymentService');
const { toSkipTake } = require('../utils/pagination');
const { ok, created } = require('../utils/response');
const { badRequest } = require('../utils/errors');

exports.checkout = async (req, res) => {
  const key = req.get('Idempotency-Key');
  if (!key || key.length < 8 || key.length > 80) throw badRequest('IDEMPOTENCY_KEY_REQUIRED', 'Idempotency-Key header (8-80 chars) is required');
  const { order, replay } = await checkoutService.checkout(req.user.id, key, req.valid.body);
  return replay ? ok(res, order) : created(res, order);
};
exports.list = async (req, res) => {
  const q = req.valid.query;
  const where = { userId: req.user.id };
  const [total, items] = await Promise.all([
    prisma.order.count({ where }),
    prisma.order.findMany({ where, include: { items: true }, orderBy: { createdAt: 'desc' }, ...toSkipTake(q) }),
  ]);
  ok(res, items, { total, page: q.page, limit: q.limit });
};
exports.get = async (req, res) => ok(res, await orderService.getForUser(req.valid.params.id, req.user.id));
// Voucher codes: only the owner of a verified-paid order can read them.
exports.codes = async (req, res) => ok(res, await orderService.getCodesForUser(req.valid.params.id, req.user.id));
exports.cancel = async (req, res) => {
  await orderService.getForUser(req.valid.params.id, req.user.id);
  await orderService.release(req.valid.params.id, 'cancelled', req.user.id, 'Cancelled by customer', { ownerId: req.user.id });
  ok(res, await orderService.getForUser(req.valid.params.id, req.user.id));
};
// Retrieve-on-return: the frontend calls this after the redirect; the gateway, not the redirect, decides.
exports.verifyPayment = async (req, res) => {
  await orderService.getForUser(req.valid.params.id, req.user.id);
  await paymentService.settleOrder(req.valid.params.id, 'verify-on-return');
  ok(res, await orderService.getForUser(req.valid.params.id, req.user.id));
};
exports.notifications = async (req, res) =>
  ok(res, await prisma.notification.findMany({ where: { userId: req.user.id }, orderBy: { createdAt: 'desc' }, take: 50 }));
