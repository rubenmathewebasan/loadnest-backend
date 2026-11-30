require('dotenv').config();
const { z } = require('zod');

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(4000),
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 chars'),
  JWT_EXPIRES_IN: z.string().default('1h'),
  CORS_ORIGINS: z.string().default('http://localhost:5173'),
  FRONTEND_URL: z.string().default('http://localhost:5173'),
  PAYMENT_PROVIDER: z.enum(['maya', 'paymongo']).default('maya'),
  MAYA_BASE_URL: z.string().default('https://pg-sandbox.paymaya.com'),
  MAYA_PUBLIC_KEY: z.string().default(''),
  MAYA_SECRET_KEY: z.string().default(''),
  // Keep true: every Maya webhook must carry a valid signature. false is for local experiments only.
  MAYA_REQUIRE_SIGNATURE: z.enum(['true', 'false']).default('true'),
  PAYMONGO_SECRET_KEY: z.string().default(''),
  PAYMONGO_WEBHOOK_SECRET: z.string().default(''),
  GEMINI_API_KEY: z.string().default(''),
  GEMINI_MODEL: z.string().default('gemini-2.5-flash'),
  // Encrypts voucher codes at rest. Generate once, back it up, do not rotate it: old codes could not be decrypted.
  CODE_ENCRYPTION_KEY: z.string().min(16, 'CODE_ENCRYPTION_KEY must be at least 16 chars'),
  RESERVATION_MINUTES: z.coerce.number().default(30),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  const keys = parsed.error.issues.map((i) => i.path.join('.')).join(', ');
  console.error(`Invalid environment configuration. Check: ${keys}`);
  process.exit(1);
}
module.exports = Object.freeze({
  ...parsed.data,
  corsOrigins: parsed.data.CORS_ORIGINS.split(',').map((s) => s.trim()),
});
