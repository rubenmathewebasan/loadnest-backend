const { manilaDayWindow, findLimitViolation } = require('../../src/utils/dailyLimit');

const item = (categoryId, quantity, limit = 3) => ({ categoryId, categoryName: `Cat ${categoryId}`, limit, quantity });

test('a purchase within the limit is allowed', () => {
  expect(findLimitViolation({ items: [item('a', 3)], used: {} })).toBe(null);
});
test('going over the limit is reported with the numbers', () => {
  const v = findLimitViolation({ items: [item('a', 2)], used: { a: 2 } });
  expect(v.limit).toBe(3);
  expect(v.alreadyBought).toBe(2);
  expect(v.requested).toBe(2);
});
test('several cart lines of one category are added together', () => {
  expect(findLimitViolation({ items: [item('a', 2), item('a', 2)], used: {} }).requested).toBe(4);
});
test('limits are tracked per category', () => {
  expect(findLimitViolation({ items: [item('a', 3), item('b', 3)], used: {} })).toBe(null);
});
test('the day runs from midnight to midnight in Manila time (UTC+8)', () => {
  // 2026-11-24 23:30 Manila = 2026-11-24 15:30 UTC
  const w = manilaDayWindow(Date.UTC(2026, 10, 24, 15, 30));
  expect(w.start.toISOString()).toBe('2026-11-23T16:00:00.000Z');
  expect(w.resetsAt.toISOString()).toBe('2026-11-24T16:00:00.000Z');
  // one minute after Manila midnight starts a new day
  const next = manilaDayWindow(Date.UTC(2026, 10, 24, 16, 1));
  expect(next.start.toISOString()).toBe('2026-11-24T16:00:00.000Z');
});
