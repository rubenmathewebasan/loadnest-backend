const crypto = require('crypto');
const MayaProvider = require('../../src/patterns/payment/MayaProvider');
const PaymentProvider = require('../../src/patterns/payment/PaymentProvider');

const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});
const provider = new MayaProvider({ publicKeys: [publicKey], MAYA_PUBLIC_KEY: 'pk-test', MAYA_SECRET_KEY: 'sk-test', FRONTEND_URL: 'http://localhost:5173' });
const payload = { id: 'pay_123', isPaid: true, status: 'PAYMENT_SUCCESS', amount: 10, currency: 'PHP', fundSource: { type: 'paymaya', details: { last4: '4154' } } };

// Signs exactly like Maya's Webhook Signature v1: flatten, sort, join with &, append nonce, RSA-SHA256, hex.
function signed(body, { nonce = 'abc123', timestamp = Date.now(), key = privateKey } = {}) {
  const str = `${MayaProvider.flatten(body).sort().join('&')}&nonce=${nonce}`;
  const v1 = crypto.createSign('RSA-SHA256').update(str).sign(key, 'hex');
  return { raw: JSON.stringify(body), headers: { 'x-maya-webhook-signature': `nonce=${nonce},v1=${v1}`, 'x-maya-webhook-timestamp': String(timestamp) } };
}

test('MayaProvider extends the abstract PaymentProvider', () => {
  expect(provider instanceof PaymentProvider).toBe(true);
  expect(provider.name).toBe('maya');
});
test('accepts a correctly signed, fresh webhook', () => {
  const { raw, headers } = signed(payload);
  expect(provider.verifyWebhook(raw, headers)).toBe(true);
});
test('rejects a payload changed after signing', () => {
  const { headers } = signed(payload);
  expect(provider.verifyWebhook(JSON.stringify({ ...payload, amount: 9999 }), headers)).toBe(false);
});
test('rejects a signature made with a different key', () => {
  const other = crypto.generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
  const { raw, headers } = signed(payload, { key: other.privateKey });
  expect(provider.verifyWebhook(raw, headers)).toBe(false);
});
test('rejects a timestamp older than 5 minutes', () => {
  const { raw, headers } = signed(payload, { timestamp: Date.now() - 10 * 60 * 1000 });
  expect(provider.verifyWebhook(raw, headers)).toBe(false);
});
test('rejects a missing signature header', () => {
  expect(provider.verifyWebhook(JSON.stringify(payload), {})).toBe(false);
});
test('parses a paid event and gives retries the same event id', () => {
  const a = provider.parseWebhook(JSON.stringify(payload));
  expect(a).toEqual({ eventId: 'pay_123:PAYMENT_SUCCESS', type: 'PAYMENT_SUCCESS', relevant: true, gatewayRef: 'pay_123', orderId: null });
  expect(provider.parseWebhook(JSON.stringify({ ...payload, updatedAt: 'later' })).eventId).toBe(a.eventId);
});
test('maps Maya payment statuses for retrievePayment', async () => {
  const map = { PAYMENT_SUCCESS: 'paid', PAYMENT_FAILED: 'failed', PAYMENT_CANCELLED: 'failed', PAYMENT_EXPIRED: 'expired', CREATED: 'pending' };
  for (const [maya, ours] of Object.entries(map)) {
    global.fetch = async () => ({ status: 200, ok: true, json: async () => ({ id: 'c', status: maya, isPaid: maya === 'PAYMENT_SUCCESS', amount: 150.5, currency: 'PHP' }) });
    const r = await provider.retrievePayment('c');
    expect(r.status).toBe(ours);
    if (ours === 'paid') { expect(r.amountCents).toBe(15050); expect(r.currency).toBe('PHP'); }
  }
});
