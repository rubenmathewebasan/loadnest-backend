const prisma = require('../config/db');

const STOP = new Set(['i', 'need', 'want', 'a', 'an', 'the', 'and', 'for', 'under', 'below', 'less', 'than', 'with', 'to', 'of', 'me', 'my', 'some', 'good', 'php', 'budget', 'max', 'please', 'any', 'buy', 'get', 'voucher', 'vouchers', 'code', 'codes', 'top', 'up', 'topup', 'prepaid', 'cheap', 'cheapest', 'best']);

function parse(query) {
  const budget = query.match(/(?:under|below|less than|max|budget|within|₱|php)\s*₱?\s*([\d,]+)/i);
  const keywords = query.toLowerCase().replace(/[^a-z0-9+#.\s]/g, ' ').split(/\s+/)
    .filter((w) => w.length > 2 && !STOP.has(w) && !/^\d+$/.test(w)).slice(0, 6);
  return { keywords, maxPriceCents: budget ? parseInt(budget[1].replace(/,/g, ''), 10) * 100 : null };
}

const select = { id: true, name: true, brand: true, priceCents: true, stock: true, category: { select: { name: true } } };

// Real DB records only, and only vouchers that still have codes in stock. Voucher codes themselves are never selected.
async function candidates(query) {
  const p = parse(query);
  const or = p.keywords.flatMap((k) => [
    { name: { contains: k, mode: 'insensitive' } },
    { brand: { contains: k, mode: 'insensitive' } },
    { description: { contains: k, mode: 'insensitive' } },
    { category: { name: { contains: k, mode: 'insensitive' } } },
  ]);
  const products = await prisma.product.findMany({
    where: {
      isActive: true, deletedAt: null, stock: { gt: 0 },
      ...(p.maxPriceCents ? { priceCents: { lte: p.maxPriceCents } } : {}),
      ...(or.length ? { OR: or } : {}),
    },
    select, take: 15, orderBy: { createdAt: 'desc' },
  });
  return { products, parsed: { keywords: p.keywords, maxPriceCents: p.maxPriceCents } };
}
module.exports = { parse, candidates };
