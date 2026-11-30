const pricing = require('../../src/services/pricingService');
const DiscountStrategy = require('../../src/patterns/discount/DiscountStrategy');
const PaymentProvider = require('../../src/patterns/payment/PaymentProvider');

test('percentage coupon uses integer centavos', () => {
  const r = pricing.price({ subtotalCents: 100000, coupon: { type: 'percentage', value: 10 } });
  expect(r.couponDiscountCents).toBe(10000);
  expect(r.shippingCents).toBe(0);
  expect(r.totalCents).toBe(90000);
});
test('fixed coupon never exceeds the amount', () => {
  const r = pricing.price({ subtotalCents: 5000, coupon: { type: 'fixed', value: 99999 } });
  expect(r.totalCents).toBe(0);
});
test('no coupon means no discount', () => {
  const r = pricing.price({ subtotalCents: 12345 });
  expect(r.totalCents).toBe(12345);
});
test('abstract classes cannot be instantiated', () => {
  expect(() => new DiscountStrategy()).toThrow();
  expect(() => new PaymentProvider('x')).toThrow();
});
