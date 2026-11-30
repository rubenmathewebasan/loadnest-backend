const paymentService = require('../services/paymentService');
const { ok } = require('../utils/response');
// Body arrives as a raw Buffer (express.raw) so signatures are verified on the exact bytes.
exports.receive = async (req, res) => {
  const raw = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : '';
  ok(res, await paymentService.handleWebhook(req.params.provider, raw, req.headers, req.query));
};
