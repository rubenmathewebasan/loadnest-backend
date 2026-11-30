const { conflict } = require('../utils/errors');

// pending_payment -> paid happens only from a verified payment. paid -> completed happens in the same transaction
// once the voucher codes are marked sold and visible to the buyer.
const TRANSITIONS = {
  pending_payment: ['paid', 'cancelled', 'expired'],
  paid: ['completed'],
  completed: [],
  cancelled: [],
  expired: [],
};
const PAID_STATES = ['paid', 'completed'];

const canTransition = (from, to) => (TRANSITIONS[from] || []).includes(to);
function assertTransition(from, to) {
  if (!canTransition(from, to)) {
    throw conflict('ILLEGAL_TRANSITION', `Cannot move order from ${from} to ${to}`, { from, to, allowed: TRANSITIONS[from] || [] });
  }
}
module.exports = { TRANSITIONS, PAID_STATES, canTransition, assertTransition };
