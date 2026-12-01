const { getProvider } = require('../../src/patterns/payment/paymentProviderFactory');

test.each(['toString', '__proto__', null])('rejects invalid provider name %p before lookup', (name) => {
  expect(() => getProvider(name)).toThrow('Unknown payment provider');
});
