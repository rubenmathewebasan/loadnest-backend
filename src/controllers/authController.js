const authService = require('../services/authService');
const prisma = require('../config/db');
const { ok, created } = require('../utils/response');
exports.register = async (req, res) => created(res, await authService.register(req.valid.body));
exports.login = async (req, res) => ok(res, await authService.login(req.valid.body));
exports.me = async (req, res) => ok(res, authService.publicUser(await prisma.user.findUnique({ where: { id: req.user.id } })));
