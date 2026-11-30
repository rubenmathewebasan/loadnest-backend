const prisma = require('../config/db');
const vault = require('../utils/codeVault');
const { notFound, conflict } = require('../utils/errors');

// All voucher-state changes live here. Raw SQL is used where Postgres row locking is needed:
// FOR UPDATE SKIP LOCKED lets two checkouts run at the same time and still never pick the same code.

// available -> reserved for an order. Throws OUT_OF_STOCK (and so rolls the transaction back) if there are not enough codes.
async function reserveCodes(tx, productId, quantity, orderId, productName) {
  const rows = await tx.$queryRaw`
    UPDATE "VoucherCode" SET status = 'reserved', "orderId" = ${orderId}, "reservedAt" = NOW()
    WHERE id IN (
      SELECT id FROM "VoucherCode"
      WHERE "productId" = ${productId} AND status = 'available'
      ORDER BY "createdAt" ASC LIMIT ${quantity}
      FOR UPDATE SKIP LOCKED
    )
    RETURNING id`;
  if (rows.length < quantity) throw conflict('OUT_OF_STOCK', `Not enough codes left for ${productName}`);
}

// reserved -> available (order cancelled, failed or expired)
const releaseCodes = (tx, orderId) =>
  tx.voucherCode.updateMany({ where: { orderId, status: 'reserved' }, data: { status: 'available', orderId: null, reservedAt: null } });

// reserved -> sold (only called after the payment was verified with the gateway)
async function sellCodes(tx, orderId, expected) {
  const r = await tx.voucherCode.updateMany({ where: { orderId, status: 'reserved' }, data: { status: 'sold', soldAt: new Date() } });
  if (r.count !== expected) throw new Error(`VOUCHER_MISMATCH order ${orderId}: expected ${expected}, sold ${r.count}`);
}

// Decrypted codes for ONE order. Callers must already have checked ownership and paid status.
async function codesForOrder(orderId) {
  const rows = await prisma.voucherCode.findMany({
    where: { orderId, status: 'sold' }, include: { product: { select: { id: true, name: true } } }, orderBy: { createdAt: 'asc' },
  });
  return rows.map((r) => ({ productId: r.product.id, productName: r.product.name, code: vault.decrypt(r.codeEnc) }));
}

// Admin: add codes. stock goes up by the number of NEW codes; the change is audited (L1-10).
async function uploadCodes(productId, codes, reason, actorId) {
  return prisma.$transaction(async (tx) => {
    const product = await tx.product.findFirst({ where: { id: productId, deletedAt: null } });
    if (!product) throw notFound('PRODUCT_NOT_FOUND', 'Product not found');
    const unique = new Map();
    for (const raw of codes) { const t = raw.trim(); if (t) unique.set(vault.fingerprint(t), t); }
    const data = [...unique].map(([codeHash, text]) => ({ productId, codeHash, codeEnc: vault.encrypt(text) }));
    const r = await tx.voucherCode.createMany({ data, skipDuplicates: true });
    let newStock = product.stock;
    if (r.count > 0) {
      const updated = await tx.product.update({ where: { id: productId }, data: { stock: { increment: r.count } } });
      newStock = updated.stock;
      await tx.stockAdjustment.create({ data: { productId, previousStock: newStock - r.count, newStock, reason, actorId } });
    }
    return { productId, uploaded: r.count, duplicatesSkipped: data.length - r.count, previousStock: newStock - r.count, newStock };
  });
}

// Admin: retire unsold codes (for example a bad batch). Only AVAILABLE codes can be retired, and stock never goes below zero.
async function retireCodes(productId, count, reason, actorId) {
  return prisma.$transaction(async (tx) => {
    const product = await tx.product.findFirst({ where: { id: productId, deletedAt: null } });
    if (!product) throw notFound('PRODUCT_NOT_FOUND', 'Product not found');
    const rows = await tx.$queryRaw`
      DELETE FROM "VoucherCode" WHERE id IN (
        SELECT id FROM "VoucherCode" WHERE "productId" = ${productId} AND status = 'available'
        ORDER BY "createdAt" DESC LIMIT ${count} FOR UPDATE SKIP LOCKED
      ) RETURNING id`;
    if (rows.length < count) throw conflict('STOCK_WOULD_BE_NEGATIVE', 'Stock cannot become negative', { available: rows.length });
    const updated = await tx.product.update({ where: { id: productId }, data: { stock: { decrement: count } } });
    await tx.stockAdjustment.create({ data: { productId, previousStock: updated.stock + count, newStock: updated.stock, reason, actorId } });
    return { productId, previousStock: updated.stock + count, newStock: updated.stock };
  });
}

module.exports = { reserveCodes, releaseCodes, sellCodes, codesForOrder, uploadCodes, retireCodes };
