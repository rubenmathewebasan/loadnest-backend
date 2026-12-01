// Defense demo helper. Runs against a running API (default http://localhost:4000/api/v1) using the seeded demo accounts.
//   node scripts/demo.js race      two buyers race for the last code (DemoPlay Mythic Pass), then an unpaid order shows no code
//   node scripts/demo.js limit     buy up to the daily limit, then show the refusal
//   node scripts/demo.js cleanup   cancel the pending demo orders so the codes go back on sale
const BASE = process.env.BASE_URL || 'http://localhost:4000/api/v1';
const PASSWORD = process.env.SEED_PASSWORD || 'Password123!';
const BUYERS = { a: 'customer@loadnest.test', b: 'buyer2@loadnest.test' };
let n = 0;

async function call(method, path, token, body, headers = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}
const login = async (email) => (await call('POST', '/auth/login', null, { email, password: PASSWORD })).body.data.token;
const find = async (q) => (await call('GET', `/products?q=${encodeURIComponent(q)}&limit=5`)).body.data[0];
const show = (label, r) => console.log(`${label}: HTTP ${r.status}`, r.body && r.body.error ? `${r.body.error.code} ${JSON.stringify(r.body.error.details || '')}` : '');
const checkout = (token) => call('POST', '/checkout', token, { contactName: 'Demo Buyer', contactPhone: '09171234567' }, { 'Idempotency-Key': `demo-${Date.now()}-${++n}` });

async function clearCart(token) {
  const cart = (await call('GET', '/cart', token)).body.data;
  for (const i of cart.items) await call('DELETE', `/cart/items/${i.productId}`, token);
}

async function race() {
  const [ta, tb] = await Promise.all([login(BUYERS.a), login(BUYERS.b)]);
  await Promise.all([clearCart(ta), clearCart(tb)]);
  const p = await find('LAST ONE');
  console.log(`Product: ${p.name} (stock ${p.stock})`);
  await Promise.all([call('POST', '/cart/items', ta, { productId: p.id, quantity: 1 }), call('POST', '/cart/items', tb, { productId: p.id, quantity: 1 })]);
  console.log('Both buyers click checkout at the same time...');
  const [ra, rb] = await Promise.all([checkout(ta), checkout(tb)]);
  show('Buyer A', ra); show('Buyer B', rb);
  const winner = ra.status === 201 ? { r: ra, t: ta } : { r: rb, t: tb };
  if (winner.r.status === 201) {
    const early = await call('GET', `/orders/${winner.r.body.data.id}/codes`, winner.t);
    show('Winner asks for the code before paying', early);
    console.log('Pay on the Maya sandbox page:', winner.r.body.data.checkoutUrl);
    console.log('After the verified payment, GET /orders/:id/codes returns the code. Run `npm run demo:cleanup` to put the code back on sale.');
  }
}

async function limit() {
  const t = await login(BUYERS.a);
  await clearCart(t);
  const p = await find('StreamDemo 1 Month'); // Streaming Cards: limit 2 per day
  console.log(`Product: ${p.name}, category ${p.category.name}, daily limit ${p.category.dailyLimit}`);
  for (let i = 1; i <= p.category.dailyLimit + 1; i++) {
    await call('POST', '/cart/items', t, { productId: p.id, quantity: 1 });
    show(`Purchase ${i}`, await checkout(t));
    await clearCart(t);
  }
}

async function cleanup() {
  for (const email of Object.values(BUYERS)) {
    const t = await login(email);
    await clearCart(t);
    const res = await call('GET', '/orders?limit=50', t);
    if (!res.body || !Array.isArray(res.body.data)) {
      console.error(`${email}: could not list orders. HTTP ${res.status}`, res.body && res.body.error);
      continue;
    }
    const orders = res.body.data.filter((o) => o.status === 'pending_payment');
    for (const o of orders) await call('POST', `/orders/${o.id}/cancel`, t);
    console.log(`${email}: cancelled ${orders.length} pending order(s)`);
  }
}

const task = { race, limit, cleanup }[process.argv[2]];
if (!task) { console.log('Usage: node scripts/demo.js race|limit|cleanup'); process.exit(1); }
task().catch((e) => { console.error(e); process.exit(1); });
