const crypto = require('crypto');

// Voucher codes are encrypted at rest (AES-256-GCM). The key comes from CODE_ENCRYPTION_KEY and is never stored in the database.
// If the key is lost or changed, existing codes cannot be decrypted, so back it up and do not rotate it casually.
function key() {
  const raw = process.env.CODE_ENCRYPTION_KEY;
  if (!raw || raw.length < 16) throw new Error('CODE_ENCRYPTION_KEY is not set (min 16 chars)');
  return crypto.createHash('sha256').update(raw).digest();
}

function encrypt(plain) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const enc = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), enc].map((b) => b.toString('base64')).join('.');
}

function decrypt(blob) {
  const [iv, tag, enc] = String(blob).split('.').map((s) => Buffer.from(s, 'base64'));
  const decipher = crypto.createDecipheriv('aes-256-gcm', key(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(enc), decipher.final()]).toString('utf8');
}

// Deterministic fingerprint (HMAC) so the same code cannot be uploaded twice, without decrypting anything.
const fingerprint = (plain) => crypto.createHmac('sha256', key()).update(String(plain).trim().toUpperCase()).digest('hex');

module.exports = { encrypt, decrypt, fingerprint };
