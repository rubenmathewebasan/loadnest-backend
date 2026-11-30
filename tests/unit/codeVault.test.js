process.env.CODE_ENCRYPTION_KEY = 'unit-test-key-unit-test-key';
const vault = require('../../src/utils/codeVault');

test('a code survives encrypt then decrypt', () => {
  expect(vault.decrypt(vault.encrypt('DEMO-ABCD-1234'))).toBe('DEMO-ABCD-1234');
});
test('the stored text does not contain the code', () => {
  expect(vault.encrypt('DEMO-ABCD-1234')).not.toContain('DEMO');
});
test('encrypting the same code twice gives different text (random IV)', () => {
  expect(vault.encrypt('SAME-CODE-0001')).not.toBe(vault.encrypt('SAME-CODE-0001'));
});
test('a tampered value is rejected', () => {
  const parts = vault.encrypt('DEMO-ABCD-1234').split('.');
  parts[2] = Buffer.from('tampered').toString('base64');
  expect(() => vault.decrypt(parts.join('.'))).toThrow();
});
test('the fingerprint ignores case and spaces, so duplicates are caught', () => {
  expect(vault.fingerprint(' demo-abcd-1234 ')).toBe(vault.fingerprint('DEMO-ABCD-1234'));
});
