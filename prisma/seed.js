require('dotenv').config();
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');
const vault = require('../src/utils/codeVault');
const prisma = new PrismaClient();

const PASSWORD = process.env.SEED_PASSWORD || 'Password123!'; // test-only demo credential

// ALL products and codes below are fictional demo data. No real brand, wallet or voucher is involved.
// [name, dailyLimit]
const categories = [['Mobile Load', 5], ['Game Credits', 3], ['Streaming Cards', 2], ['E-Wallet Vouchers', 3], ['Gift Cards', 2]];
// [sku, name, brand, category, priceCents, codeCount]
const products = [
  ['ML-001', 'SampleLoad P50', 'SampleLoad', 'Mobile Load', 5000, 20],
  ['ML-002', 'SampleLoad P100', 'SampleLoad', 'Mobile Load', 10000, 20],
  ['ML-003', 'SampleLoad P300', 'SampleLoad', 'Mobile Load', 30000, 12],
  ['ML-004', 'SampleLoad P500', 'SampleLoad', 'Mobile Load', 50000, 10],
  ['ML-005', 'DemoTel Data 1GB', 'DemoTel', 'Mobile Load', 9900, 15],
  ['GC-001', 'DemoPlay 100 Credits', 'DemoPlay', 'Game Credits', 9900, 15],
  ['GC-002', 'DemoPlay 500 Credits', 'DemoPlay', 'Game Credits', 49900, 10],
  ['GC-003', 'DemoPlay 1000 Credits', 'DemoPlay', 'Game Credits', 99900, 4],
  ['GC-004', 'DemoPlay Mythic Pass (LAST ONE)', 'DemoPlay', 'Game Credits', 79900, 1], // one code only: used to demo the last-code race
  ['GC-005', 'PixelQuest 60 Gems', 'PixelQuest', 'Game Credits', 5900, 18],
  ['GC-006', 'PixelQuest 300 Gems', 'PixelQuest', 'Game Credits', 29900, 8],
  ['SC-001', 'StreamDemo 1 Month', 'StreamDemo', 'Streaming Cards', 14900, 12],
  ['SC-002', 'StreamDemo 3 Months', 'StreamDemo', 'Streaming Cards', 39900, 6],
  ['SC-003', 'MusicDemo Premium 1 Month', 'MusicDemo', 'Streaming Cards', 11900, 10],
  ['EW-001', 'PayDemo Cash-in P200', 'PayDemo', 'E-Wallet Vouchers', 20000, 15],
  ['EW-002', 'PayDemo Cash-in P500', 'PayDemo', 'E-Wallet Vouchers', 50000, 10],
  ['EW-003', 'PayDemo Cash-in P1000', 'PayDemo', 'E-Wallet Vouchers', 100000, 5],
  ['GF-001', 'ShopDemo Gift Card P250', 'ShopDemo', 'Gift Cards', 25000, 10],
  ['GF-002', 'ShopDemo Gift Card P500', 'ShopDemo', 'Gift Cards', 50000, 8],
  ['GF-003', 'FoodDemo Voucher P300', 'FoodDemo', 'Gift Cards', 30000, 10],
];

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const chunk = () => Array.from(crypto.randomBytes(4), (b) => ALPHABET[b % ALPHABET.length]).join('');
const makeCode = (sku) => `DEMO-${sku.replace('-', '')}-${chunk()}-${chunk()}`;

async function main() {
  const hash = await bcrypt.hash(PASSWORD, 10);
  const upsertUser = (email, name, role) => prisma.user.upsert({ where: { email }, update: {}, create: { email, name, role, passwordHash: hash } });
  await upsertUser('admin@booknook.test', 'Store Admin', 'admin');
  await upsertUser('customer@booknook.test', 'Regular Customer', 'customer');
  await upsertUser('buyer2@booknook.test', 'Second Buyer', 'customer');

  const cat = {};
  for (const [name, dailyLimit] of categories) cat[name] = await prisma.category.upsert({ where: { name }, update: { dailyLimit }, create: { name, dailyLimit } });

  for (const [sku, name, brand, category, priceCents, codeCount] of products) {
    const product = await prisma.product.upsert({
      where: { sku }, update: {},
      create: { sku, name, brand, priceCents, stock: 0, categoryId: cat[category].id, description: `${name}. Demo voucher: delivered as a one-time code after payment.` },
    });
    // Only generate codes the first time, so re-running the seed never changes sold codes.
    if ((await prisma.voucherCode.count({ where: { productId: product.id } })) === 0) {
      const codes = new Set();
      while (codes.size < codeCount) codes.add(makeCode(sku));
      await prisma.voucherCode.createMany({ data: [...codes].map((c) => ({ productId: product.id, codeEnc: vault.encrypt(c), codeHash: vault.fingerprint(c) })) });
    }
    const available = await prisma.voucherCode.count({ where: { productId: product.id, status: 'available' } });
    await prisma.product.update({ where: { id: product.id }, data: { stock: available } });
  }

  const inYear = new Date(); inYear.setFullYear(inYear.getFullYear() + 1);
  const coupons = [
    { code: 'WELCOME10', type: 'percentage', value: 10, minSpendCents: 5000, perCustomerLimit: 1 },
    { code: 'SAVE20', type: 'fixed', value: 2000, minSpendCents: 20000, usageLimit: 100 },
    { code: 'EXPIRED5', type: 'percentage', value: 5, expiresAt: new Date('2020-01-01') },
  ];
  for (const c of coupons) await prisma.coupon.upsert({ where: { code: c.code }, update: {}, create: { ...c, expiresAt: c.expiresAt || inYear } });
  console.log('Seed complete. Demo logins (test only): admin@booknook.test / customer@booknook.test / buyer2@booknook.test');
}
main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
