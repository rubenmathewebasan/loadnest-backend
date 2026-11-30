const prisma = require('../config/db');
const { toSkipTake } = require('../utils/pagination');
const { PAID_STATES } = require('./orderStateMachine');
const { notFound, unprocessable } = require('../utils/errors');
const orderService = require('./orderService');

async function dashboard() {
  const paidWhere = { status: { in: PAID_STATES } };
  const [paidOrders, pendingOrders, flaggedOrders, gross, lowStock, codeCounts] = await Promise.all([
    prisma.order.count({ where: paidWhere }),
    prisma.order.count({ where: { status: 'pending_payment' } }),
    prisma.order.count({ where: { flagged: true } }),
    prisma.order.aggregate({ _sum: { totalCents: true }, where: paidWhere }),
    prisma.product.findMany({ where: { isActive: true, deletedAt: null, stock: { lte: 5 } }, select: { id: true, name: true, stock: true }, orderBy: { stock: 'asc' } }),
    prisma.voucherCode.groupBy({ by: ['status'], _count: { _all: true } }),
  ]);
  const codes = { available: 0, reserved: 0, sold: 0 };
  for (const c of codeCounts) codes[c.status] = c._count._all;
  return { paidOrders, pendingOrders, flaggedOrders, grossSalesCents: gross._sum.totalCents || 0, lowStock, codes };
}

async function listOrders(q) {
  const where = {
    ...(q.status ? { status: q.status } : {}),
    ...(q.flagged != null ? { flagged: q.flagged } : {}),
    ...(q.from || q.to ? { createdAt: { ...(q.from ? { gte: q.from } : {}), ...(q.to ? { lte: q.to } : {}) } } : {}),
  };
  const [total, items] = await Promise.all([
    prisma.order.count({ where }),
    prisma.order.findMany({ where, include: { items: true, user: { select: { id: true, email: true, name: true } } }, orderBy: { createdAt: 'desc' }, ...toSkipTake(q) }),
  ]);
  return { items, meta: { total, page: q.page, limit: q.limit } };
}

// ---- coupons ----
const listCoupons = () => prisma.coupon.findMany({ orderBy: { createdAt: 'desc' } });
function checkCoupon(d) {
  if (d.type === 'percentage' && (d.value < 1 || d.value > 100)) throw unprocessable('VALIDATION_ERROR', 'Percentage must be 1-100');
}
const createCoupon = (d) => { checkCoupon(d); return prisma.coupon.create({ data: { ...d, code: d.code.toUpperCase() } }); };
async function updateCoupon(id, d) {
  const c = await prisma.coupon.findUnique({ where: { id } });
  if (!c) throw notFound('COUPON_NOT_FOUND', 'Coupon not found');
  checkCoupon({ type: d.type || c.type, value: d.value ?? c.value });
  return prisma.coupon.update({ where: { id }, data: d });
}

module.exports = { dashboard, listOrders, listCoupons, createCoupon, updateCoupon, orderService };
