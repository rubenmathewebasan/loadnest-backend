const { unprocessable } = require('../utils/errors');

async function validate(tx, rawCode, userId, subtotalCents) {
  const coupon = await tx.coupon.findUnique({ where: { code: String(rawCode).trim().toUpperCase() } });
  if (!coupon || !coupon.isActive) throw unprocessable('COUPON_INVALID', 'Coupon is not valid');
  if (coupon.expiresAt && coupon.expiresAt < new Date()) throw unprocessable('COUPON_EXPIRED', 'Coupon has expired');
  if (subtotalCents < coupon.minSpendCents) {
    throw unprocessable('COUPON_MIN_SPEND_NOT_MET', 'Minimum spend not reached', { minSpendCents: coupon.minSpendCents });
  }
  if (coupon.usageLimit != null && coupon.usedCount >= coupon.usageLimit) throw unprocessable('COUPON_EXHAUSTED', 'Coupon usage limit reached');
  if (coupon.perCustomerLimit != null) {
    const used = await tx.couponRedemption.count({ where: { couponId: coupon.id, userId } });
    if (used >= coupon.perCustomerLimit) throw unprocessable('COUPON_CUSTOMER_LIMIT', 'You have already used this coupon');
  }
  return coupon;
}

// Atomic: the increment only succeeds while usage is under the limit.
async function redeem(tx, coupon, userId, orderId) {
  const r = await tx.coupon.updateMany({
    where: { id: coupon.id, ...(coupon.usageLimit != null ? { usedCount: { lt: coupon.usageLimit } } : {}) },
    data: { usedCount: { increment: 1 } },
  });
  if (r.count === 0) throw unprocessable('COUPON_EXHAUSTED', 'Coupon usage limit reached');
  await tx.couponRedemption.create({ data: { couponId: coupon.id, userId, orderId } });
}
module.exports = { validate, redeem };
