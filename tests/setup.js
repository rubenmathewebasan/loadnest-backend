// Integration tests use a SEPARATE database. Put its URLs in .env.test (same keys as .env). Never point tests at production data.
const fs = require('fs');
const path = require('path');
const testEnv = path.join(__dirname, '..', '.env.test');
if (fs.existsSync(testEnv)) require('dotenv').config({ path: testEnv, override: true });
process.env.NODE_ENV = 'test';
process.env.GEMINI_API_KEY = ''; // tests must never call the real AI provider; the proxy falls back to keyword search
process.env.CODE_ENCRYPTION_KEY = process.env.CODE_ENCRYPTION_KEY || 'integration-test-key-integration-test-key';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'integration-test-secret-integration';
process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgresql://unused';
