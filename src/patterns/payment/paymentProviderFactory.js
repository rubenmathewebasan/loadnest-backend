const env = require('../../config/env');
const MayaProvider = require('./MayaProvider');
const PayMongoProvider = require('./PayMongoProvider');
const { badRequest } = require('../../utils/errors');

const registry = { maya: MayaProvider, paymongo: PayMongoProvider };
const cache = {};

// Factory Method: callers get a provider by name and use it only through the base contract.
function getProvider(name = env.PAYMENT_PROVIDER) {
  if (typeof name !== 'string' || !Object.prototype.hasOwnProperty.call(registry, name)) {
    throw badRequest('UNKNOWN_PROVIDER', 'Unknown payment provider');
  }
  const Provider = registry[name];
  if (!cache[name]) cache[name] = new Provider(env);
  return cache[name];
}
module.exports = { getProvider };
