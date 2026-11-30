const { toView } = require('../../services/topupAssistantService');
const retrieval = require('../../services/aiRetrievalService');
const env = require('../../config/env');

// Proxy: same interface (recommend) as the real service, adding cache, logging and fallback.
class TopupAssistantProxy {
  constructor(real, ttlMs = 5 * 60 * 1000) {
    this.real = real;
    this.ttlMs = ttlMs;
    this.cache = new Map();
  }
  async recommend(query, { requestId } = {}) {
    const key = query.trim().toLowerCase();
    const hit = this.cache.get(key);
    if (hit && hit.expires > Date.now()) return { ...hit.value, cached: true };
    try {
      if (!env.GEMINI_API_KEY) throw new Error('AI not configured');
      const value = await this.real.recommend(query);
      this.cache.set(key, { value, expires: Date.now() + this.ttlMs });
      if (this.cache.size > 200) this.cache.delete(this.cache.keys().next().value);
      return value;
    } catch (e) {
      // Never leak provider errors; log a short reason and fall back to keyword search.
      console.error(JSON.stringify({ requestId, ai: 'fallback', reason: e.response ? `status ${e.response.status}` : e.message }));
      const { products, parsed } = await retrieval.candidates(query);
      return { source: 'fallback', aiAssisted: false, summary: 'AI suggestions are unavailable right now. Here are matching vouchers from keyword search.', parsed, products: products.slice(0, 8).map((p) => toView(p)) };
    }
  }
}
module.exports = TopupAssistantProxy;
