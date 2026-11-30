const discounts = require('../patterns/discount/discountFactory');

// Composes strategies chosen by the factory. Everything is integer centavos.
function price({ subtotalCents, coupon }) {
  const couponDiscountCents = coupon ? discounts.forCoupon(coupon).calculate(subtotalCents) : 0;
  const shippingCents = 0; // digital delivery: the codes appear on the order page, nothing is shipped
  const totalCents = subtotalCents - couponDiscountCents + shippingCents;
  return { subtotalCents, couponDiscountCents, shippingCents, totalCents, currency: 'PHP' };
}
module.exports = { price };
