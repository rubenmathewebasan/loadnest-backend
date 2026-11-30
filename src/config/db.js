const { PrismaClient } = require('@prisma/client');
// Singleton: Node's module cache guarantees one PrismaClient for the whole app.
const prisma = new PrismaClient();
module.exports = prisma;
