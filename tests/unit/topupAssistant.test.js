jest.mock('../../src/services/aiRetrievalService', () => ({ candidates: jest.fn() }));
jest.mock('../../src/patterns/ai/GeminiClient', () => ({ generateJson: jest.fn() }));
jest.mock('../../src/config/env', () => ({ GEMINI_API_KEY: 'test-key' }));

const retrieval = require('../../src/services/aiRetrievalService');
const gemini = require('../../src/patterns/ai/GeminiClient');
const { TopupAssistantService } = require('../../src/services/topupAssistantService');
const TopupAssistantProxy = require('../../src/patterns/ai/TopupAssistantProxy');

const products = Array.from({ length: 6 }, (_, index) => ({
  id: `product-${index + 1}`,
  name: `Voucher ${index + 1}`,
  brand: 'Demo',
  category: { name: 'Mobile Load' },
  priceCents: 5000,
  stock: 1,
}));

beforeEach(() => {
  retrieval.candidates.mockReset().mockResolvedValue({
    products,
    parsed: { keywords: ['demo'], maxPriceCents: null },
  });
  gemini.generateJson.mockReset();
});

afterEach(() => jest.restoreAllMocks());

test('keeps only unique candidate IDs and returns no more than five AI picks', async () => {
  gemini.generateJson.mockResolvedValue(JSON.stringify({
    summary: 'Matches',
    picks: [
      ...products.map((p) => ({ productId: p.id, reason: 'Matches the request' })),
      { productId: 'not-a-candidate', reason: 'Invented product' },
      { productId: products[0].id, reason: 'Duplicate' },
    ],
  }));

  const result = await new TopupAssistantService().recommend('demo vouchers');

  expect(result.products.map((p) => p.id)).toEqual(products.slice(0, 5).map((p) => p.id));
});

test('falls back to at most five database candidates when Gemini fails', async () => {
  gemini.generateJson.mockRejectedValue(new Error('Gemini unavailable'));
  jest.spyOn(console, 'error').mockImplementation(() => {});

  const result = await new TopupAssistantProxy(new TopupAssistantService()).recommend('demo vouchers', { requestId: 'test' });

  expect(result.source).toBe('fallback');
  expect(result.aiAssisted).toBe(false);
  expect(result.products.map((p) => p.id)).toEqual(products.slice(0, 5).map((p) => p.id));
});
