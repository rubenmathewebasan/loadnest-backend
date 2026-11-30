const axios = require('axios');
const crypto = require('crypto');
const PaymentProvider = require('./PaymentProvider');

const basic = (key) => `Basic ${Buffer.from(`${key}:`).toString('base64')}`;

class PayMongoProvider extends PaymentProvider {
  constructor(cfg) {
    super('paymongo');
    this.cfg = cfg;
    this.http = axios.create({ baseURL: 'https://api.paymongo.com/v1', timeout: 10000 });
    this.auth = { Authorization: basic(cfg.PAYMONGO_SECRET_KEY) };
  }

  async createCheckout({ order, buyer }) {
    const fe = this.cfg.FRONTEND_URL;
    const { data } = await this.http.post(
      '/checkout_sessions',
      {
        data: {
          attributes: {
            line_items: [{ currency: order.currency, amount: order.totalCents, name: `BookNook order ${order.id.slice(0, 8)}`, quantity: 1 }],
            payment_method_types: ['gcash', 'paymaya', 'card'],
            success_url: `${fe}/orders/${order.id}?payment=success`,
            cancel_url: `${fe}/orders/${order.id}?payment=cancelled`,
            reference_number: order.id,
            description: 'BookNook campus bookstore order',
            billing: { name: buyer.name, email: buyer.email },
            metadata: { orderId: order.id },
          },
        },
      },
      { headers: this.auth },
    );
    return { reference: data.data.id, url: data.data.attributes.checkout_url };
  }

  async retrievePayment(reference) {
    const { data } = await this.http.get(`/checkout_sessions/${reference}`, { headers: this.auth });
    const a = data.data.attributes;
    const paid = (a.payments || []).find((p) => p.attributes && p.attributes.status === 'paid');
    if (paid) return { status: 'paid', amountCents: paid.attributes.amount, currency: paid.attributes.currency };
    if (a.status === 'expired') return { status: 'expired', amountCents: null, currency: null };
    return { status: 'pending', amountCents: null, currency: null };
  }

  // Paymongo-Signature: t=<ts>,te=<test>,li=<live>; HMAC-SHA256 over `${t}.${rawBody}`.
  verifyWebhook(rawBody, headers) {
    const header = headers['paymongo-signature'];
    const secret = this.cfg.PAYMONGO_WEBHOOK_SECRET;
    if (!header || !secret) return false;
    const parts = Object.fromEntries(header.split(',').map((p) => p.split('=')));
    if (!parts.t) return false;
    let livemode;
    try { livemode = !!JSON.parse(rawBody).data.attributes.livemode; } catch { return false; }
    const provided = livemode ? parts.li : parts.te;
    if (!provided) return false;
    const expected = crypto.createHmac('sha256', secret).update(`${parts.t}.${rawBody}`).digest('hex');
    const a = Buffer.from(expected), b = Buffer.from(provided);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  parseWebhook(rawBody) {
    let b;
    try { b = JSON.parse(rawBody); } catch { return null; }
    const attrs = b && b.data && b.data.attributes;
    if (!attrs || !b.data.id) return null;
    const resource = attrs.data || {};
    return {
      eventId: b.data.id,
      type: attrs.type,
      gatewayRef: resource.id || null,
      orderId: (resource.attributes && resource.attributes.reference_number) || null,
      relevant: attrs.type === 'checkout_session.payment.paid',
    };
  }
}
module.exports = PayMongoProvider;
