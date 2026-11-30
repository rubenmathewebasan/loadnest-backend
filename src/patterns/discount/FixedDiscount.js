const DiscountStrategy = require('./DiscountStrategy');
class FixedDiscount extends DiscountStrategy {
  constructor(cents) { super(); this.cents = cents; }
  calculate(amountCents) { return Math.min(amountCents, this.cents); }
  describe() { return `${this.cents / 100} PHP off`; }
}
module.exports = FixedDiscount;
