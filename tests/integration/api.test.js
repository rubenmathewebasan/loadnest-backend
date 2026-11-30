// Integration tests: real HTTP requests (Supertest) against the Express app and a real test database.
// Run with `npm run test:integration` after `npx prisma migrate deploy` on the test database (.env.test).
const request = require('supertest');
const prisma = require('../../src/config/db');
const app = require('../../src/app');
const paymentService = require('../../src/services/paymentService');
const voucherService = require('../../src/services/voucherService');

const API = '/api/v1';
const tag = Date.now().toString(36);
const password = 'Password123!';
let catMain, catLimit, prodA, prodLast, prodLimit, u1, u2;
let keyN = 0;
const key = () => `it-${tag}-${++keyN}-key`;
const auth = (u) => ({ Authorization: `Bearer ${u.token}` });
const codes = (prefix, n) => Array.from({ length: n }, (_, i) => `${prefix}-${tag}-${i}`.toUpperCase());

async function register(name) {
  const email = `${name}.${tag}@loadnest-test.local`;
  const res = await request(app).post(`${API}/auth/register`).send({ email, password, name });
  expect(res.status).toBe(201);
  return { email, id: res.body.data.user.id, token: res.body.data.token };
}
const addToCart = (u, productId, quantity) => request(app).post(`${API}/cart/items`).set(auth(u)).send({ productId, quantity });
const checkout = (u, extra = {}) =>
  request(app).post(`${API}/checkout`).set(auth(u)).set('Idempotency-Key', key()).send({ contactName: 'Test Buyer', contactPhone: '09171234567', ...extra });

beforeAll(async () => {
  // Never call Maya from tests: the payment session is faked, everything else is real.
  jest.spyOn(paymentService, 'createSession').mockImplementation(async (order) => ({ reference: `ref-${order.id}`, url: 'https://pay.example.test/checkout' }));
  catMain = await prisma.category.create({ data: { name: `IT Main ${tag}`, dailyLimit: 10 } });
  catLimit = await prisma.category.create({ data: { name: `IT Limit ${tag}`, dailyLimit: 2 } });
  const mk = (sku, name, brand, categoryId, priceCents) => prisma.product.create({ data: { sku: `${sku}-${tag}`, name, brand, categoryId, priceCents } });
  prodA = await mk('A', `ZzDemo 100 ${tag}`, `ZzBrand${tag}`, catMain.id, 10000);
  prodLast = await mk('L', `ZzDemo Last One ${tag}`, 'ZzBrand', catMain.id, 20000);
  prodLimit = await mk('Q', `ZzDemo Limited ${tag}`, 'ZzBrand', catLimit.id, 5000);
  await voucherService.uploadCodes(prodA.id, codes('AAA', 5), 'test seed', 'test');
  await voucherService.uploadCodes(prodLast.id, codes('LLL', 1), 'test seed', 'test');
  await voucherService.uploadCodes(prodLimit.id, codes('QQQ', 6), 'test seed', 'test');
  u1 = await register('buyer1');
  u2 = await register('buyer2');
});

afterAll(async () => {
  const productIds = [prodA, prodLast, prodLimit].filter(Boolean).map((p) => p.id);
  const userIds = [u1, u2].filter(Boolean).map((u) => u.id);
  await prisma.order.deleteMany({ where: { userId: { in: userIds } } });
  await prisma.voucherCode.deleteMany({ where: { productId: { in: productIds } } });
  await prisma.stockAdjustment.deleteMany({ where: { productId: { in: productIds } } });
  await prisma.cartItem.deleteMany({ where: { userId: { in: userIds } } });
  await prisma.product.deleteMany({ where: { id: { in: productIds } } });
  await prisma.category.deleteMany({ where: { id: { in: [catMain, catLimit].filter(Boolean).map((c) => c.id) } } });
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  await prisma.$disconnect();
});

test('1. auth: duplicate email returns 409, wrong password returns a generic 401', async () => {
  const dup = await request(app).post(`${API}/auth/register`).send({ email: u1.email, password, name: 'Dup' });
  expect(dup.status).toBe(409);
  const bad = await request(app).post(`${API}/auth/login`).send({ email: u1.email, password: 'WrongPassword1' });
  expect(bad.status).toBe(401);
  expect(bad.body.error.code).toBe('INVALID_CREDENTIALS');
  const inject = await request(app).post(`${API}/auth/login`).send({ email: { $ne: null }, password: { $ne: null } });
  expect(inject.status).toBe(422);
});

test('2. roles: a customer token gets 403 on admin routes, no token gets 401', async () => {
  expect((await request(app).get(`${API}/admin/dashboard`).set(auth(u1))).status).toBe(403);
  expect((await request(app).post(`${API}/admin/products/${prodA.id}/codes`).set(auth(u1)).send({ codes: ['ABCD-1234'] })).status).toBe(403);
  expect((await request(app).get(`${API}/admin/dashboard`)).status).toBe(401);
});

test('3. pricing: client totals are rejected, the server computes the total, codes stay hidden until paid', async () => {
  await addToCart(u1, prodA.id, 2);
  const tampered = await checkout(u1, { totalCents: 1, priceCents: 1 });
  expect(tampered.status).toBe(422);
  const res = await checkout(u1);
  expect(res.status).toBe(201);
  const order = res.body.data;
  expect(order.status).toBe('pending_payment');
  expect(order.subtotalCents).toBe(20000); // 2 x 100.00 from the database
  expect(order.shippingCents).toBe(0);
  expect(order.deliveryMethod).toBe('digital');
  expect(JSON.stringify(order)).not.toContain('AAA-'); // no code text in the order response
  const early = await request(app).get(`${API}/orders/${order.id}/codes`).set(auth(u1));
  expect(early.status).toBe(409);
  expect(early.body.error.code).toBe('ORDER_NOT_PAID');
  expect((await request(app).get(`${API}/orders/${order.id}/codes`).set(auth(u2))).status).toBe(404); // someone else's order
  const replay = await request(app).post(`${API}/checkout`).set(auth(u1)).set('Idempotency-Key', 'fixed-key-12345').send({ contactName: 'T', contactPhone: '09171234567' });
  const again = await request(app).post(`${API}/checkout`).set(auth(u1)).set('Idempotency-Key', 'fixed-key-12345').send({ contactName: 'T', contactPhone: '09171234567' });
  expect(again.body.data.id).toBe(replay.body.data.id); // same key, same order
});

test('4. stock: two buyers race for the last code, exactly one wins and one gets OUT_OF_STOCK', async () => {
  await addToCart(u1, prodLast.id, 1);
  await addToCart(u2, prodLast.id, 1);
  const [a, b] = await Promise.all([checkout(u1), checkout(u2)]);
  expect([a.status, b.status].sort()).toEqual([201, 409]);
  const loser = a.status === 409 ? a : b;
  expect(loser.body.error.code).toBe('OUT_OF_STOCK');
  const reserved = await prisma.voucherCode.count({ where: { productId: prodLast.id, status: 'reserved' } });
  expect(reserved).toBe(1);
  expect((await prisma.product.findUnique({ where: { id: prodLast.id } })).stock).toBe(0);
});

test('5. daily limit: the buyer is refused above the category limit and told when to retry', async () => {
  await request(app).delete(`${API}/cart/items/${prodLast.id}`).set(auth(u2)); // leftover from the race test
  await addToCart(u2, prodLimit.id, 2);
  expect((await checkout(u2)).status).toBe(201); // 2 of 2 used (pending orders count)
  await request(app).delete(`${API}/cart/items/${prodLimit.id}`).set(auth(u2));
  await addToCart(u2, prodLimit.id, 1);
  const res = await checkout(u2);
  expect(res.status).toBe(422);
  expect(res.body.error.code).toBe('DAILY_LIMIT_REACHED');
  expect(res.body.error.details.limit).toBe(2);
  expect(res.body.error.details.alreadyBought).toBe(2);
  expect(new Date(res.body.error.details.resetsAt).getTime()).toBeGreaterThan(Date.now());
});

test('6. webhook: a request with a bad signature is rejected with 401 and changes nothing', async () => {
  const before = await prisma.paymentEvent.count();
  const res = await request(app).post(`${API}/webhooks/maya`).set('Content-Type', 'application/json')
    .set('X-Maya-Webhook-Signature', 'nonce=abc,v1=deadbeef').set('X-Maya-Webhook-Timestamp', String(Date.now()))
    .send(JSON.stringify({ id: 'pay_fake', isPaid: true, status: 'PAYMENT_SUCCESS', amount: 1, currency: 'PHP' }));
  expect(res.status).toBe(401);
  expect(res.body.error.code).toBe('INVALID_SIGNATURE');
  expect(await prisma.paymentEvent.count()).toBe(before);
});

test('7. AI: with the provider unavailable the endpoint falls back to keyword search over real products', async () => {
  const res = await request(app).post(`${API}/ai/topup-finder`).set(auth(u1)).send({ query: `ZzBrand${tag} vouchers under 500` });
  expect(res.status).toBe(200);
  expect(res.body.data.source).toBe('fallback');
  expect(res.body.data.aiAssisted).toBe(false);
  const ids = res.body.data.products.map((p) => p.id);
  expect(ids).toContain(prodA.id);
  expect(ids).not.toContain(prodLast.id); // sold out, so never suggested
  expect(JSON.stringify(res.body)).not.toMatch(/AAA-|LLL-|QQQ-/); // never any code text
});
