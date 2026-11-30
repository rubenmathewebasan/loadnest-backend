const { canTransition, assertTransition } = require('../../src/services/orderStateMachine');

test('allows the documented happy path', () => {
  expect(canTransition('pending_payment', 'paid')).toBe(true);
  expect(canTransition('paid', 'completed')).toBe(true);
});
test('unpaid orders can be cancelled or expire', () => {
  expect(canTransition('pending_payment', 'cancelled')).toBe(true);
  expect(canTransition('pending_payment', 'expired')).toBe(true);
});
test('a paid order cannot be cancelled', () => {
  expect(canTransition('paid', 'cancelled')).toBe(false);
  expect(canTransition('completed', 'cancelled')).toBe(false);
});
test('rejects illegal transitions with ILLEGAL_TRANSITION (409)', () => {
  let err;
  try { assertTransition('cancelled', 'completed'); } catch (e) { err = e; }
  expect(err.status).toBe(409);
  expect(err.code).toBe('ILLEGAL_TRANSITION');
});
