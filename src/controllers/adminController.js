const adminService = require('../services/adminService');
const productService = require('../services/productService');
const voucherService = require('../services/voucherService');
const paymentService = require('../services/paymentService');
const orderService = require('../services/orderService');
const { ok, created } = require('../utils/response');

exports.dashboard = async (req, res) => ok(res, await adminService.dashboard());
exports.listProducts = async (req, res) => { const r = await productService.list({ sort: 'newest', ...req.valid.query }, { admin: true }); ok(res, r.items, r.meta); };
exports.createProduct = async (req, res) => created(res, await productService.create(req.valid.body));
exports.updateProduct = async (req, res) => ok(res, await productService.update(req.valid.params.id, req.valid.body));
exports.deleteProduct = async (req, res) => { await productService.remove(req.valid.params.id); res.status(204).end(); };
exports.uploadCodes = async (req, res) => created(res, await voucherService.uploadCodes(req.valid.params.id, req.valid.body.codes, req.valid.body.reason, req.user.id));
// Negative delta only: retires unsold codes. Adding stock goes through uploadCodes.
exports.adjustStock = async (req, res) => ok(res, await voucherService.retireCodes(req.valid.params.id, -req.valid.body.delta, req.valid.body.reason, req.user.id));
exports.listOrders = async (req, res) => { const r = await adminService.listOrders(req.valid.query); ok(res, r.items, r.meta); };
exports.getOrder = async (req, res) => ok(res, await orderService.getById(req.valid.params.id));
exports.setOrderStatus = async (req, res) => ok(res, await orderService.adminTransition(req.valid.params.id, req.valid.body.status, req.user.id, req.valid.body.note));
exports.reconcile = async (req, res) => { const r = await paymentService.settleOrder(req.valid.params.id, 'admin-reconcile'); ok(res, { ...r, order: await orderService.getById(req.valid.params.id) }); };
exports.listCoupons = async (req, res) => ok(res, await adminService.listCoupons());
exports.createCoupon = async (req, res) => created(res, await adminService.createCoupon(req.valid.body));
exports.updateCoupon = async (req, res) => ok(res, await adminService.updateCoupon(req.valid.params.id, req.valid.body));
