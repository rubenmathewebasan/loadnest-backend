const { z } = require('zod');
const { pageSchema } = require('../utils/pagination');

const id = z.string().uuid();
const money = z.number().int().min(0).max(100000000);
const bool = z.enum(['true', 'false']).transform((v) => v === 'true');

module.exports = {
  idParam: { params: z.object({ id }) },
  productIdParam: { params: z.object({ productId: id }) },
  register: { body: z.object({ email: z.string().email().max(120).transform((e) => e.toLowerCase()), password: z.string().min(8).max(72), name: z.string().trim().min(1).max(80) }).strict() },
  login: { body: z.object({ email: z.string().email().max(120).transform((e) => e.toLowerCase()), password: z.string().min(1).max(72) }).strict() },
  productQuery: {
    query: z.object({
      ...pageSchema,
      q: z.string().trim().max(80).optional(),
      categoryId: id.optional(),
      minPrice: z.coerce.number().int().min(0).optional(),
      maxPrice: z.coerce.number().int().min(0).optional(),
      sort: z.enum(['newest', 'price_asc', 'price_desc']).default('newest'),
    }).strict(),
  },
  cartAdd: { body: z.object({ productId: id, quantity: z.number().int().min(1).max(20) }).strict() },
  cartSet: { params: z.object({ productId: id }), body: z.object({ quantity: z.number().int().min(1).max(20) }).strict() },
  checkout: {
    body: z.object({
      couponCode: z.string().trim().min(1).max(40).optional(),
      contactName: z.string().trim().min(1).max(80),
      contactPhone: z.string().trim().min(7).max(20),
    }).strict(),
  },
  pageQuery: { query: z.object({ ...pageSchema }).strict() },
  aiQuery: { body: z.object({ query: z.string().trim().min(3).max(300) }).strict() },
  adminProductCreate: {
    body: z.object({
      sku: z.string().trim().min(1).max(40), name: z.string().trim().min(1).max(160), brand: z.string().trim().max(120).optional(),
      description: z.string().max(2000).default(''), priceCents: money,
      imageUrl: z.string().url().max(500).optional(), categoryId: id, isActive: z.boolean().default(true),
    }).strict(),
  },
  adminProductUpdate: {
    params: z.object({ id }),
    body: z.object({
      name: z.string().trim().min(1).max(160), brand: z.string().trim().max(120),
      description: z.string().max(2000), priceCents: money, imageUrl: z.string().url().max(500), categoryId: id, isActive: z.boolean(),
    }).partial().strict(),
  },
  // Stock only goes up by uploading codes, so adjustments here retire unsold codes (negative delta).
  stockAdjust: { params: z.object({ id }), body: z.object({ delta: z.number().int().min(-100000).refine((n) => n < 0, 'delta must be negative; add stock with POST /admin/products/:id/codes'), reason: z.string().trim().min(3).max(200) }).strict() },
  codeUpload: { params: z.object({ id }), body: z.object({ codes: z.array(z.string().trim().min(4).max(64)).min(1).max(500), reason: z.string().trim().min(3).max(200).default('Code upload') }).strict() },
  adminOrderQuery: {
    query: z.object({
      ...pageSchema,
      status: z.enum(['pending_payment', 'paid', 'completed', 'cancelled', 'expired']).optional(),
      flagged: bool.optional(),
      from: z.coerce.date().optional(), to: z.coerce.date().optional(),
    }).strict(),
  },
  adminOrderStatus: { params: z.object({ id }), body: z.object({ status: z.enum(['completed']), note: z.string().max(200).optional() }).strict() },
  couponCreate: {
    body: z.object({
      code: z.string().trim().min(3).max(40).regex(/^[A-Za-z0-9_-]+$/), type: z.enum(['percentage', 'fixed']), value: z.number().int().min(1).max(100000000),
      minSpendCents: money.default(0), expiresAt: z.coerce.date().optional(), usageLimit: z.number().int().min(1).optional(),
      perCustomerLimit: z.number().int().min(1).optional(), isActive: z.boolean().default(true),
    }).strict(),
  },
  couponUpdate: {
    params: z.object({ id }),
    body: z.object({ value: z.number().int().min(1), minSpendCents: money, expiresAt: z.coerce.date().nullable(), usageLimit: z.number().int().min(1).nullable(), perCustomerLimit: z.number().int().min(1).nullable(), isActive: z.boolean() }).partial().strict(),
  },
};
