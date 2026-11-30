const env = require('../config/env');
const prisma = require('../config/db');
const pricing = require('./pricingService');
const couponService = require('./couponService');
const orderService = require('./orderService');
const voucherService = require('./voucherService');
const purchaseLimits = require('./purchaseLimitService');
const paymentService = require('./paymentService');
const { unprocessable, conflict } = require('../utils/errors');

async function createOrderTx(userId, key, body) {
  return prisma.$transaction(async (tx) => {
    // Lock this buyer's row so two simultaneous checkouts by the same account cannot both pass the daily limit.
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
    const user = await tx.user.findUnique({ where: { id: userId } });
    const cart = await tx.cartItem.findMany({ where: { userId }, include: { product: { include: { category: true } } } });
    if (!cart.length) throw unprocessable('CART_EMPTY', 'Your cart is empty');
    for (const c of cart) {
      if (!c.product.isActive || c.product.deletedAt) throw conflict('PRODUCT_UNAVAILABLE', `${c.product.name} is no longer available`);
    }
    // Business rule: daily purchase limit per category (counts pending and paid orders).
    await purchaseLimits.assertWithinDailyLimit(tx, userId, cart);

    // Prices come from the database; nothing from the client is trusted.
    const subtotalCents = cart.reduce((s, c) => s + c.product.priceCents * c.quantity, 0);
    const coupon = body.couponCode ? await couponService.validate(tx, body.couponCode, userId, subtotalCents) : null;
    const totals = pricing.price({ subtotalCents, coupon });
    if (totals.totalCents <= 0) throw unprocessable('TOTAL_INVALID', 'Order total must be greater than zero');

    // Stock guard: conditional decrement guarantees the counter never goes below zero.
    for (const c of cart) {
      const r = await tx.product.updateMany({
        where: { id: c.productId, isActive: true, deletedAt: null, stock: { gte: c.quantity } },
        data: { stock: { decrement: c.quantity } },
      });
      if (r.count === 0) throw conflict('OUT_OF_STOCK', `Not enough codes left for ${c.product.name}`);
    }

    const expiresAt = new Date(Date.now() + env.RESERVATION_MINUTES * 60 * 1000);
    const order = await tx.order.create({
      data: {
        userId, ...totals, couponCode: coupon ? coupon.code : null,
        contactName: body.contactName, contactPhone: body.contactPhone, idempotencyKey: key,
        gatewayProvider: env.PAYMENT_PROVIDER, expiresAt,
        items: { create: cart.map((c) => ({ productId: c.productId, name: c.product.name, unitPriceCents: c.product.priceCents, quantity: c.quantity, lineTotalCents: c.product.priceCents * c.quantity })) },
        reservations: { create: cart.map((c) => ({ productId: c.productId, quantity: c.quantity, expiresAt })) },
        history: { create: { fromStatus: null, toStatus: 'pending_payment', actorId: userId, note: 'Order created' } },
      },
    });
    // Reserve the actual voucher codes for this order (row-locked, so two buyers never get the same code).
    for (const c of cart) await voucherService.reserveCodes(tx, c.productId, c.quantity, order.id, c.product.name);
    if (coupon) await couponService.redeem(tx, coupon, userId, order.id);
    return { orderId: order.id, user };
  }, { timeout: 15000 });
}

async function checkout(userId, key, body) {
  const find = () => prisma.order.findUnique({ where: { userId_idempotencyKey: { userId, idempotencyKey: key } }, include: orderService.orderInclude });
  const existing = await find();
  if (existing) return { order: existing, replay: true };

  let created;
  try {
    created = await createOrderTx(userId, key, body);
  } catch (e) {
    if (e.code === 'P2002') { // concurrent request with the same key won the race
      const again = await find();
      if (again) return { order: again, replay: true };
    }
    throw e;
  }

  try {
    const order = await orderService.getById(created.orderId);
    const session = await paymentService.createSession(order, created.user);
    await prisma.order.update({ where: { id: order.id }, data: { gatewayRef: session.reference, checkoutUrl: session.url } });
  } catch (e) {
    await orderService.release(created.orderId, 'cancelled', userId, 'Payment session could not be created', { strict: false });
    throw e;
  }
  return { order: await orderService.getById(created.orderId), replay: false };
}
module.exports = { checkout };
