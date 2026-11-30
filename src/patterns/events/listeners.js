const events = require('./orderEvents');
const prisma = require('../../config/db');

const messages = {
  paid: 'Payment received.',
  completed: 'Your voucher codes are ready. Open the order to view them.',
  cancelled: 'Your order was cancelled and the vouchers were released.',
  expired: 'Your order expired because payment was not completed.',
};

// Observer: adding a listener never touches orderService.
events.on('order.status_changed', async ({ orderId, userId, to }) => {
  try {
    await prisma.notification.create({ data: { userId, orderId, message: messages[to] || `Order is now ${to}` } });
  } catch (e) {
    console.error('notification listener failed:', e.message);
  }
});
