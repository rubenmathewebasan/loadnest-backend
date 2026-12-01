// Maya Checkout provider (concrete PaymentProvider). Contract used by paymentService:
//   createCheckout({ order, buyer }) -> { reference, url }
//   retrievePayment(gatewayRef)      -> { status: 'paid'|'failed'|'expired'|'pending', amountCents, currency }
//   verifyWebhook(rawBody, headers, query) -> boolean
//   parseWebhook(rawBody)            -> { eventId, type, relevant, gatewayRef, orderId } | null
const crypto = require('crypto');
const PaymentProvider = require('./PaymentProvider');
const keys = require('./mayaWebhookKeys');


const TOLERANCE_MS = 5 * 60 * 1000;
const PAID = new Set(['PAYMENT_SUCCESS', 'CHECKOUT_SUCCESS']);
// L2-07: a failed or cancelled payment leaves the order non-paid and releases the stock; the customer retries with a NEW session.
// (If money still arrives later, orderService.markPaid flags the order PAID_AFTER_CANCELLED instead of silently reviving it.)
const CANCELLED = new Set(['PAYMENT_CANCELLED', 'CHECKOUT_CANCELLED']);
const FAILED = new Set(['PAYMENT_FAILED', 'CHECKOUT_FAILURE', 'CHECKOUT_FAILED']);
const EXPIRED = new Set(['PAYMENT_EXPIRED', 'CHECKOUT_DROPOUT']);


const pesos = (cents) => Number((cents / 100).toFixed(2));


// Same flattening as Maya's sample code: dotted keys, skip null / '' / undefined / empty array / empty object.
function flatten(obj, prefix = '', out = []) {
  Object.entries(obj).forEach(([k, v]) => {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length) || (typeof v === 'object' && !Object.keys(v).length)) return;
    if (typeof v === 'object') { flatten(v, key, out); return; }
    out.push(`${key}=${String(v)}`);
  });
  return out;
}


async function call(baseUrl, method, path, apiKey, body) {
  if (!apiKey) throw new Error('Maya API key is not set');
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: { Authorization: `Basic ${Buffer.from(`${apiKey}:`).toString('base64')}`, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(10000),
  });
  const json = await res.json().catch(() => null);
  if (res.status === 404) return null;
  if (!res.ok) { const e = new Error(`Maya ${res.status}`); e.response = { status: res.status, data: json }; throw e; }
  return json;
}


class MayaProvider extends PaymentProvider {
  // The factory calls `new MayaProvider(env)`, so settings come from config/env.js (process.env is only a fallback).
  constructor(options = {}) {
    super('maya'); // the base class stores the provider name
    const pick = (k, d) => options[k] || process.env[k] || d;
    this.baseUrl = pick('MAYA_BASE_URL', 'https://pg-sandbox.paymaya.com').replace(/\/$/, '');
    this.publicKey = pick('MAYA_PUBLIC_KEY', '');
    this.secretKey = pick('MAYA_SECRET_KEY', '');
    this.frontendUrl = pick('FRONTEND_URL', '');
    this.requireSignature = String(options.MAYA_REQUIRE_SIGNATURE ?? process.env.MAYA_REQUIRE_SIGNATURE ?? 'true') !== 'false';
    // Sandbox and production use different webhook-signing keys; the base URL decides which pair applies.
    this.publicKeys = options.publicKeys || (this.baseUrl.includes('sandbox') ? keys.SANDBOX : keys.PRODUCTION);
  }

  // Create Checkout uses the PUBLIC key. checkoutId is also the paymentId.
  async createCheckout({ order }) {
    const value = pesos(order.totalCents);
    const back = `${this.frontendUrl}/orders/${order.id}`;
    const json = await call(this.baseUrl, 'POST', '/checkout/v1/checkouts', this.publicKey, {
      totalAmount: { value, currency: order.currency || 'PHP' },
      items: [{ name: `LoadNest order ${order.id}`, quantity: 1, amount: { value }, totalAmount: { value } }],
      requestReferenceNumber: String(order.id),
      redirectUrl: { success: `${back}?payment=return`, failure: `${back}?payment=return`, cancel: `${back}?payment=cancelled` }, // informational pages only
      metadata: { orderId: String(order.id) },
    });
    if (!json || !json.checkoutId || !json.redirectUrl) throw new Error('Unexpected Maya response');
    return { reference: json.checkoutId, url: json.redirectUrl };
  }

  // Retrieve Payment uses the SECRET key. 404 just means no payment attempt yet.
  async retrievePayment(gatewayRef) {
    const json = await call(this.baseUrl, 'GET', `/payments/v1/payments/${encodeURIComponent(gatewayRef)}`, this.secretKey);
    if (!json) return { status: 'pending', amountCents: null, currency: null };
    const status = json.status || json.paymentStatus;
    if (json.isPaid === true || PAID.has(status)) {
      const raw = json.amount && typeof json.amount === 'object' ? json.amount.value : json.amount;
      const cents = Math.round(Number(raw) * 100);
      return { status: 'paid', amountCents: Number.isFinite(cents) ? cents : null, currency: json.currency || null }; // unreadable amount => mismatch => flagged, never paid
    }
    if (EXPIRED.has(status)) return { status: 'expired' };
    if (FAILED.has(status) || CANCELLED.has(status)) return { status: 'failed' };
    return { status: 'pending' };
  }

  // Maya Webhook Signature v1: RSA-SHA256 over sorted flattened payload + "&nonce=...", hex, plus a 5 minute timestamp window.
  verifyWebhook(rawBody, headers) {
    const header = headers['x-maya-webhook-signature'];
    if (!header) {
      if (!this.requireSignature) { console.warn('[maya] webhook accepted WITHOUT signature (dev only)'); return true; }
      return false;
    }
    const ts = Number(headers['x-maya-webhook-timestamp']);
    if (!Number.isFinite(ts) || Math.abs(Date.now() - ts) > TOLERANCE_MS) return false;
    const parts = Object.fromEntries(header.split(',').map((kv) => { const i = kv.indexOf('='); return [kv.slice(0, i).trim(), kv.slice(i + 1).trim()]; }));
    if (!parts.nonce || !parts.v1) return false;
    let payload;
    try { payload = JSON.parse(rawBody); } catch (_) { return false; }
    if (!payload || typeof payload !== 'object') return false;
    const signed = `${flatten(payload).sort().join('&')}&nonce=${parts.nonce}`;
    return this.publicKeys.some((k) => { try { return crypto.createVerify('RSA-SHA256').update(signed).verify(k, parts.v1, 'hex'); } catch (_) { return false; } });
  }
  // TODO: verify with real Maya sandbox payload
  parseWebhook(rawBody) {
    let b; try { b = JSON.parse(rawBody); } catch (_) { return null; }
    if (!b || !b.id) return null;
    const status = b.paymentStatus || b.status || 'UNKNOWN';
    // gatewayRef must match what createCheckout stored (the checkoutId). Fall back to the payment id if the payload has none.
    const gatewayRef = b.checkoutId || b.id;
    const rawOrderId = b.requestReferenceNumber || (b.metadata && b.metadata.orderId) || null;
    // Retries and replays resend the same payment, so the unique event key is payment id + status (never the timestamp).
    // paymentService re-queries Maya (retrievePayment) before changing any order, so the payload is only a trigger.
    return {
      eventId: `${b.id}:${status}`,
      type: status,
      relevant: PAID.has(status) || FAILED.has(status) || CANCELLED.has(status) || EXPIRED.has(status),
      gatewayRef,
      orderId: rawOrderId ? String(rawOrderId) : null,
    };
  }
}
MayaProvider.flatten = flatten;
module.exports = MayaProvider;