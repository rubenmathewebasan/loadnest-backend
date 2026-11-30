const cartService = require('../services/cartService');
const { ok } = require('../utils/response');
exports.get = async (req, res) => ok(res, await cartService.getCart(req.user.id));
exports.add = async (req, res) => ok(res, await cartService.addItem(req.user.id, req.valid.body.productId, req.valid.body.quantity));
exports.set = async (req, res) => ok(res, await cartService.setQuantity(req.user.id, req.valid.params.productId, req.valid.body.quantity));
exports.remove = async (req, res) => ok(res, await cartService.removeItem(req.user.id, req.valid.params.productId));
