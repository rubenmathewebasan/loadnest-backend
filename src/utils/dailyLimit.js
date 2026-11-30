// Pure helpers for the daily purchase limit, so the rule can be unit-tested without a database.
const MANILA_OFFSET_MS = 8 * 60 * 60 * 1000; // Philippines: UTC+8, no daylight saving
const DAY_MS = 24 * 60 * 60 * 1000;

// The current "day" runs from midnight to midnight in Manila time.
function manilaDayWindow(now = Date.now()) {
  const start = Math.floor((now + MANILA_OFFSET_MS) / DAY_MS) * DAY_MS - MANILA_OFFSET_MS;
  return { start: new Date(start), resetsAt: new Date(start + DAY_MS) };
}

// items: [{ categoryId, categoryName, limit, quantity }]   used: { [categoryId]: quantityAlreadyBoughtToday }
// Returns the first category that would go over its limit, or null.
function findLimitViolation({ items, used = {} }) {
  const requested = {};
  const meta = {};
  for (const it of items) {
    requested[it.categoryId] = (requested[it.categoryId] || 0) + it.quantity;
    meta[it.categoryId] = { name: it.categoryName, limit: it.limit };
  }
  for (const id of Object.keys(requested)) {
    const alreadyBought = used[id] || 0;
    if (alreadyBought + requested[id] > meta[id].limit) {
      return { categoryId: id, category: meta[id].name, limit: meta[id].limit, alreadyBought, requested: requested[id] };
    }
  }
  return null;
}

module.exports = { manilaDayWindow, findLimitViolation };
