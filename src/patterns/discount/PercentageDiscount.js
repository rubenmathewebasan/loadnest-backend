const DiscountStrategy = require('./DiscountStrategy');
const { percentOf } = require('../../utils/money');
class PercentageDiscount extends DiscountStrategy {
  constructor(percent) { super(); this.percent = percent; }
  calculate(amountCents) { return Math.min(amountCents, percentOf(amountCents, this.percent)); }
  describe() { return `${this.percent}% off`; }
}
module.exports = PercentageDiscount;
