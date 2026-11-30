const prisma = require('../config/db');
const paymentService = require('./paymentService');
const orderService = require('./orderService');

// Releases stock for unpaid orders. Checks the gateway first so a late payment is never lost.
async function run() {
  const stale = await prisma.order.findMany({ where: { status: 'pending_payment', expiresAt: { lt: new Date() } }, take: 50 });
  for (const o of stale) {
    try {
      if (o.gatewayRef) await paymentService.settleOrder(o.id, 'expiry-job');
      const fresh = await prisma.order.findUnique({ where: { id: o.id } });
      if (fresh.status === 'pending_payment') await orderService.release(o.id, 'expired', null, 'Reservation expired', { strict: false });
    } catch (e) {
      console.error('expiry job skipped order', o.id, e.message); // unsure about payment: do not release
    }
  }
}
const start = (ms = 60000) => setInterval(run, ms).unref();
module.exports = { run, start };
