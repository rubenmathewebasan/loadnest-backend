const prisma = require('../config/db');
const events = require('../patterns/events/orderEvents');
const { assertTransition, canTransition, PAID_STATES } = require('./orderStateMachine');
const voucherService = require('./voucherService');
const { notFound, conflict } = require('../utils/errors');


// Voucher codes are deliberately NOT included here: they are only ever returned by getCodesForUser.
const orderInclude = { items: true, history: { orderBy: { createdAt: 'asc' } } };


// Conditional update (status must still equal what we read) + history row, inside a transaction.
async function changeStatus(tx, order, to, actorId, note, data = {}) {
  assertTransition(order.status, to);
  const r = await tx.order.updateMany({ where: { id: order.id, status: order.status }, data: { status: to, ...data } });
  if (r.count !== 1) throw conflict('ORDER_STATE_CHANGED', 'Order changed concurrently, retry');
  await tx.orderStatusHistory.create({ data: { orderId: order.id, fromStatus: order.status, toStatus: to, actorId, note } });
}


const emit = (order, to) => events.emit('order.status_changed', { orderId: order.id, userId: order.userId, to });


// Cancel/expire a pending order and give back stock, voucher codes and coupon usage.
// strict=false makes it a silent no-op when the order is no longer pending (webhook path).
async function release(orderId, to, actorId, note, { strict = true, ownerId } = {}) {
  const result = await prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({ where: { id: orderId }, include: { reservations: true } });
    if (!order || (ownerId && order.userId !== ownerId)) throw notFound('ORDER_NOT_FOUND', 'Order not found');
    if (!strict && !canTransition(order.status, to)) return { changed: false, order };
    await changeStatus(tx, order, to, actorId, note);
    for (const r of order.reservations.filter((x) => x.status === 'active')) {
      await tx.product.update({ where: { id: r.productId }, data: { stock: { increment: r.quantity } } });
      await tx.reservation.update({ where: { id: r.id }, data: { status: 'released' } });
    }
    await voucherService.releaseCodes(tx, orderId);
    const red = await tx.couponRedemption.findUnique({ where: { orderId } });
    if (red) {
      await tx.couponRedemption.delete({ where: { id: red.id } });
      await tx.coupon.update({ where: { id: red.couponId }, data: { usedCount: { decrement: 1 } } });
    }
    return { changed: true, order };
  });
  if (result.changed) emit(result.order, to);
  return result;
}


// Idempotent: replays are no-ops. A paid-after-release payment is flagged, never silently reversed.
async function markPaid(orderId, actorId, note) {
  const result = await prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({ where: { id: orderId } });
    if (!order) throw notFound('ORDER_NOT_FOUND', 'Order not found');
    if (PAID_STATES.includes(order.status)) return { changed: false, order };
    if (order.status !== 'pending_payment') {
      await tx.order.update({ where: { id: orderId }, data: { flagged: true, flagReason: `PAID_AFTER_${order.status.toUpperCase()}` } });
      return { changed: false, flagged: true, order };
    }
    await changeStatus(tx, order, 'paid', actorId, note, { paidAt: new Date() });
    const active = await tx.reservation.findMany({ where: { orderId, status: 'active' } });
    await tx.reservation.updateMany({ where: { orderId, status: 'active' }, data: { status: 'consumed' } });
    await voucherService.sellCodes(tx, orderId, active.reduce((sum, r) => sum + r.quantity, 0));
    // Remove only the products this order bought, so items the buyer added to the cart meanwhile stay there.
    const bought = await tx.orderItem.findMany({ where: { orderId }, select: { productId: true } });
    await tx.cartItem.deleteMany({ where: { userId: order.userId, productId: { in: bought.map((i) => i.productId) } } });
    // Codes are delivered the moment payment is verified, so the order completes in the same transaction.
    await changeStatus(tx, { ...order, status: 'paid' }, 'completed', null, 'Voucher codes delivered');
    return { changed: true, order };
  });
  if (result.changed) { emit(result.order, 'paid'); emit(result.order, 'completed'); }
  return result;
}


async function adminTransition(orderId, to, actorId, note) {
  const result = await prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({ where: { id: orderId } });
    if (!order) throw notFound('ORDER_NOT_FOUND', 'Order not found');
    if (['paid', 'cancelled', 'expired'].includes(to)) {
      throw conflict('TRANSITION_NOT_ALLOWED_FOR_ADMIN', `Status ${to} is set by payment events or cancellation, not manually`);
    }
    await changeStatus(tx, order, to, actorId, note || 'Updated by admin');
    return order;
  });
  emit(result, to);
  return getById(orderId);
}


async function flagOrder(orderId, reason) {
  await prisma.order.update({ where: { id: orderId }, data: { flagged: true, flagReason: reason } });
}


const getById = (id) => prisma.order.findUnique({ where: { id }, include: orderInclude });


async function getForUser(id, userId) {
  const order = await prisma.order.findFirst({ where: { id, userId }, include: orderInclude });
  if (!order) throw notFound('ORDER_NOT_FOUND', 'Order not found');
  return order;
}


// Codes are revealed only to the owner of an order whose payment was verified.
async function getCodesForUser(id, userId) {
  const order = await getForUser(id, userId); // 404 for someone else's order
  if (!PAID_STATES.includes(order.status)) throw conflict('ORDER_NOT_PAID', 'Voucher codes are available after payment is confirmed', { status: order.status });
  return { orderId: id, codes: await voucherService.codesForOrder(id) };
}


module.exports = { orderInclude, release, markPaid, adminTransition, flagOrder, getById, getForUser, getCodesForUser };