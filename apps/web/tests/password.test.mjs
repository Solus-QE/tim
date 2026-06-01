import { test } from 'node:test';
import assert from 'node:assert/strict';

const {
  hashPassword,
  passwordPolicyError,
  verifyPassword,
} = await import('../src/lib/password.ts');

test('passwordPolicyError requires a long non-space password', () => {
  assert.match(passwordPolicyError('short'), /at least 12/);
  assert.match(passwordPolicyError('            '), /non-space/);
  assert.equal(passwordPolicyError('correct horse battery staple'), null);
});

test('hashPassword verifies the original password only', async () => {
  const encoded = await hashPassword('correct horse battery staple');

  assert.match(encoded, /^scrypt\$v1\$ln=14,r=8,p=1\$/);
  assert.equal(await verifyPassword('correct horse battery staple', encoded), true);
  assert.equal(await verifyPassword('wrong horse battery staple', encoded), false);
});

test('verifyPassword rejects malformed hashes', async () => {
  assert.equal(await verifyPassword('anything', null), false);
  assert.equal(await verifyPassword('anything', 'not-a-real-hash'), false);
});
