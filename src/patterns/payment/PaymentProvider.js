// Abstract base class: the contract every gateway adapter must satisfy.
class PaymentProvider {
  constructor(name) {
    if (new.target === PaymentProvider) throw new Error('PaymentProvider is abstract');
    this.name = name;
  }
  /** @returns {Promise<{reference:string,url:string}>} */
  async createCheckout(/* { order, buyer } */) { throw new Error(`${this.name}.createCheckout not implemented`); }
  /** @returns {Promise<{status:'paid'|'failed'|'expired'|'pending',amountCents:number|null,currency:string|null}>} */
  async retrievePayment(/* reference */) { throw new Error(`${this.name}.retrievePayment not implemented`); }
  /** @returns {boolean} true only when the webhook is authentic */
  verifyWebhook(/* rawBody, headers, query */) { throw new Error(`${this.name}.verifyWebhook not implemented`); }
  /** @returns {{eventId:string,type:string,gatewayRef:string,orderId:string|null,relevant:boolean}|null} */
  parseWebhook(/* rawBody */) { throw new Error(`${this.name}.parseWebhook not implemented`); }
}
module.exports = PaymentProvider;
