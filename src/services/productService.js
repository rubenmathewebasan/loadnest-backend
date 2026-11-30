const prisma = require('../config/db');
const { toSkipTake } = require('../utils/pagination');
const { notFound } = require('../utils/errors');

const SORTS = {
  newest: { createdAt: 'desc' },
  price_asc: { priceCents: 'asc' },
  price_desc: { priceCents: 'desc' },
};
const include = { category: true };

async function list(q, { admin = false } = {}) {
  const where = {
    ...(admin ? { deletedAt: null } : { isActive: true, deletedAt: null }),
    ...(q.q ? { OR: [{ name: { contains: q.q, mode: 'insensitive' } }, { brand: { contains: q.q, mode: 'insensitive' } }] } : {}),
    ...(q.categoryId ? { categoryId: q.categoryId } : {}),
    ...(q.minPrice != null || q.maxPrice != null
      ? { priceCents: { ...(q.minPrice != null ? { gte: q.minPrice } : {}), ...(q.maxPrice != null ? { lte: q.maxPrice } : {}) } }
      : {}),
  };
  const [total, items] = await Promise.all([
    prisma.product.count({ where }),
    prisma.product.findMany({ where, include, orderBy: SORTS[q.sort], ...toSkipTake(q) }),
  ]);
  return { items, meta: { total, page: q.page, limit: q.limit } };
}

async function getPublic(id) {
  const p = await prisma.product.findFirst({ where: { id, isActive: true, deletedAt: null }, include });
  if (!p) throw notFound('PRODUCT_NOT_FOUND', 'Product not found');
  return p;
}
const getAny = async (id) => {
  const p = await prisma.product.findFirst({ where: { id, deletedAt: null }, include });
  if (!p) throw notFound('PRODUCT_NOT_FOUND', 'Product not found');
  return p;
};

// New products start with no codes (stock 0); stock only changes through code upload, checkout and retirement.
const create = (data) => prisma.product.create({ data: { ...data, stock: 0 }, include });
async function update(id, data) {
  await getAny(id);
  return prisma.product.update({ where: { id }, data, include });
}
// Soft delete keeps order history intact.
async function remove(id) {
  await getAny(id);
  await prisma.product.update({ where: { id }, data: { deletedAt: new Date(), isActive: false } });
}

module.exports = { list, getPublic, getAny, create, update, remove };
