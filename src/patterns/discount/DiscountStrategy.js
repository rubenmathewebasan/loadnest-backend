// Abstract Strategy contract with two abstract operations.
class DiscountStrategy {
  constructor() {
    if (new.target === DiscountStrategy) throw new Error('DiscountStrategy is abstract');
  }
  calculate(/* amountCents */) { throw new Error(`${this.constructor.name}.calculate not implemented`); }
  describe() { throw new Error(`${this.constructor.name}.describe not implemented`); }
}
module.exports = DiscountStrategy;
