const prisma = require('../config/db');
const { getProvider } = require('../patterns/payment/paymentProviderFactory');
const orderService = require('./orderService');
const { unauthorized, badGateway, notFound } = require('../utils/errors');

// Facade: controllers call one method; provider calls, signature checks and error mapping stay here.
async function createSession(order, user) {
  try {
    return await getProvider(order.gatewayProvider).createCheckout({ order, buyer: user });
  } catch (e) {
    console.error('payment session failed:', e.response ? e.response.status : e.message);
    throw badGateway('PAYMENT_PROVIDER_ERROR', 'Payment provider is unavailable, please try again');
  }
}

// Ask the gateway for the truth (status, amount, currency) and apply it. Safe to call repeatedly.
async function settleOrder(orderId, source) {
  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (!order) throw notFound('ORDER_NOT_FOUND', 'Order not found');
  if (!order.gatewayRef) return { outcome: 'no_session' };
  let info;
  try {
    info = await getProvider(order.gatewayProvider).retrievePayment(order.gatewayRef);
  } catch (e) {
    console.error('payment verification failed:', e.response ? e.response.status : e.message);
    throw badGateway('PAYMENT_PROVIDER_ERROR', 'Could not verify payment with the provider');
  }
  if (info.status === 'paid') {
    if (info.amountCents !== order.totalCents || info.currency !== order.currency) {
      const reason = `AMOUNT_MISMATCH expected ${order.totalCents} ${order.currency}, gateway reported ${info.amountCents} ${info.currency}`;
      console.error(JSON.stringify({ orderId, reason }));
      await orderService.flagOrder(orderId, reason);
      return { outcome: 'mismatch' };
    }
    await orderService.markPaid(orderId, null, `Payment verified (${source})`);
    return { outcome: 'paid' };
  }
  if (info.status === 'failed' || info.status === 'expired') {
    const to = info.status === 'expired' ? 'expired' : 'cancelled';
    await orderService.release(orderId, to, null, `Payment ${info.status} (${source})`, { strict: false });
    return { outcome: info.status };
  }
  return { outcome: 'pending' };
}

async function handleWebhook(providerName, rawBody, headers, query) {
  const provider = getProvider(providerName);
  if (!provider.verifyWebhook(rawBody, headers, query)) throw unauthorized('INVALID_SIGNATURE', 'Invalid webhook signature');
  const evt = provider.parseWebhook(rawBody);
  if (!evt) return { status: 'ignored' };

  let record;
  try {
    record = await prisma.paymentEvent.create({ data: { provider: provider.name, eventId: evt.eventId, type: evt.type, payload: JSON.parse(rawBody) } });
  } catch (e) {
    if (e.code !== 'P2002') throw e;
    record = await prisma.paymentEvent.findUnique({ where: { provider_eventId: { provider: provider.name, eventId: evt.eventId } } });
    if (record.processedAt) return { status: 'duplicate' }; // replay: nothing changes
  }
  if (!evt.relevant) {
    await prisma.paymentEvent.update({ where: { id: record.id }, data: { processedAt: new Date(), outcome: 'ignored_type' } });
    return { status: 'ignored' };
  }
  const or = [];
  if (evt.gatewayRef) or.push({ gatewayRef: evt.gatewayRef });
  if (evt.orderId) or.push({ id: evt.orderId });
  const order = or.length ? await prisma.order.findFirst({ where: { OR: or } }) : null;
  if (!order) {
    await prisma.paymentEvent.update({ where: { id: record.id }, data: { processedAt: new Date(), outcome: 'order_not_found' } });
    return { status: 'ignored' };
  }
  const { outcome } = await settleOrder(order.id, 'webhook');
  await prisma.paymentEvent.update({ where: { id: record.id }, data: { processedAt: new Date(), outcome, orderId: order.id } });
  return { status: 'processed', outcome };
}
module.exports = { createSession, settleOrder, handleWebhook };
