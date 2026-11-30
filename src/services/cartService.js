const prisma = require('../config/db');
const { notFound, conflict } = require('../utils/errors');

async function getCart(userId) {
  const rows = await prisma.cartItem.findMany({ where: { userId }, include: { product: true }, orderBy: { createdAt: 'asc' } });
  const items = rows.map((r) => ({
    productId: r.productId,
    name: r.product.name,
    unitPriceCents: r.product.priceCents,
    quantity: r.quantity,
    lineTotalCents: r.product.priceCents * r.quantity,
    stock: r.product.stock,
    available: r.product.isActive && !r.product.deletedAt && r.product.stock >= r.quantity,
  }));
  return { items, subtotalCents: items.reduce((s, i) => s + i.lineTotalCents, 0), currency: 'PHP' };
}

async function loadBuyable(productId) {
  const p = await prisma.product.findFirst({ where: { id: productId, isActive: true, deletedAt: null } });
  if (!p) throw notFound('PRODUCT_NOT_FOUND', 'Product not found');
  return p;
}
function assertStock(p, qty) {
  if (qty > p.stock) throw conflict('INSUFFICIENT_STOCK', `Only ${p.stock} in stock`, { available: p.stock });
}

async function addItem(userId, productId, quantity) {
  const p = await loadBuyable(productId);
  const existing = await prisma.cartItem.findUnique({ where: { userId_productId: { userId, productId } } });
  const next = (existing ? existing.quantity : 0) + quantity;
  assertStock(p, next);
  await prisma.cartItem.upsert({
    where: { userId_productId: { userId, productId } },
    create: { userId, productId, quantity: next },
    update: { quantity: next },
  });
  return getCart(userId);
}
async function setQuantity(userId, productId, quantity) {
  const p = await loadBuyable(productId);
  assertStock(p, quantity);
  const r = await prisma.cartItem.updateMany({ where: { userId, productId }, data: { quantity } });
  if (r.count === 0) throw notFound('CART_ITEM_NOT_FOUND', 'Item not in cart');
  return getCart(userId);
}
async function removeItem(userId, productId) {
  await prisma.cartItem.deleteMany({ where: { userId, productId } });
  return getCart(userId);
}
module.exports = { getCart, addItem, setQuantity, removeItem };
