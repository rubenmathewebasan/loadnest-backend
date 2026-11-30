const { unprocessable } = require('../utils/errors');
const { manilaDayWindow, findLimitViolation } = require('../utils/dailyLimit');

// Rule: one account may buy at most Category.dailyLimit vouchers per category per day (Manila time).
// Pending-payment orders count too, so opening many unpaid orders cannot get around the limit.
// Cancelled and expired orders do not count: those vouchers went back on sale.
async function assertWithinDailyLimit(tx, userId, cart) {
  const { start, resetsAt } = manilaDayWindow();
  const categoryIds = [...new Set(cart.map((c) => c.product.categoryId))];
  const rows = await tx.orderItem.findMany({
    where: {
      order: { userId, createdAt: { gte: start }, status: { notIn: ['cancelled', 'expired'] } },
      product: { categoryId: { in: categoryIds } },
    },
    select: { quantity: true, product: { select: { categoryId: true } } },
  });
  const used = {};
  for (const r of rows) used[r.product.categoryId] = (used[r.product.categoryId] || 0) + r.quantity;

  const violation = findLimitViolation({
    used,
    items: cart.map((c) => ({ categoryId: c.product.categoryId, categoryName: c.product.category.name, limit: c.product.category.dailyLimit, quantity: c.quantity })),
  });
  if (violation) {
    throw unprocessable('DAILY_LIMIT_REACHED', `Daily limit for ${violation.category} is ${violation.limit}`, {
      category: violation.category, limit: violation.limit, alreadyBought: violation.alreadyBought, requested: violation.requested, resetsAt,
    });
  }
}
module.exports = { assertWithinDailyLimit };
