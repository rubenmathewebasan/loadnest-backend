const prisma = require('../config/db');
const productService = require('../services/productService');
const { ok } = require('../utils/response');
exports.listProducts = async (req, res) => { const r = await productService.list(req.valid.query); ok(res, r.items, r.meta); };
exports.getProduct = async (req, res) => ok(res, await productService.getPublic(req.valid.params.id));
exports.categories = async (req, res) => ok(res, await prisma.category.findMany({ orderBy: { name: 'asc' } }));
