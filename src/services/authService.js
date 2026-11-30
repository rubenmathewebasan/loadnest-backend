const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const prisma = require('../config/db');
const { conflict, unauthorized } = require('../utils/errors');

const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);
const publicUser = (u) => ({ id: u.id, email: u.email, name: u.name, role: u.role });
const sign = (u) => jwt.sign({ sub: u.id, role: u.role }, env.JWT_SECRET, { algorithm: 'HS256', expiresIn: env.JWT_EXPIRES_IN });

async function register({ email, password, name }) {
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) throw conflict('EMAIL_TAKEN', 'An account with this email already exists');
  const user = await prisma.user.create({ data: { email, name, passwordHash: await bcrypt.hash(password, 10) } });
  return { user: publicUser(user), token: sign(user) };
}

async function login({ email, password }) {
  const user = await prisma.user.findUnique({ where: { email } });
  const ok = await bcrypt.compare(password, user ? user.passwordHash : DUMMY_HASH);
  if (!user || !ok) throw unauthorized('INVALID_CREDENTIALS', 'Invalid email or password');
  return { user: publicUser(user), token: sign(user) };
}
module.exports = { register, login, publicUser };
