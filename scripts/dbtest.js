require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();
p.$queryRaw`select 1 as ok`
  .then((r) => console.log('CONNECTED', r))
  .catch((e) => console.log('FAILED:', e.message.split('\n').slice(-3).join(' ')))
  .finally(() => p.$disconnect());