const PercentageDiscount = require('./PercentageDiscount');
const FixedDiscount = require('./FixedDiscount');
// Factory: selects the strategy at runtime from data.
module.exports = {
  forCoupon: (coupon) => (coupon.type === 'percentage' ? new PercentageDiscount(coupon.value) : new FixedDiscount(coupon.value)),
};
