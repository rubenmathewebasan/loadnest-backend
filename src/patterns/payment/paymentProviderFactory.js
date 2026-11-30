const env = require('../../config/env');
const MayaProvider = require('./MayaProvider');
const PayMongoProvider = require('./PayMongoProvider');
const { badRequest } = require('../../utils/errors');

const registry = { maya: MayaProvider, paymongo: PayMongoProvider };
const cache = {};

// Factory Method: callers get a provider by name and use it only through the base contract.
function getProvider(name = env.PAYMENT_PROVIDER) {
  const Provider = registry[name];
  if (!Provider) throw badRequest('UNKNOWN_PROVIDER', 'Unknown payment provider');
  if (!cache[name]) cache[name] = new Provider(env);
  return cache[name];
}
module.exports = { getProvider };
