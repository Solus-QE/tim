import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.AUTH_SECRET = 'test_secret_at_least_32_chars_xxxxxxxxx';

const {
  buildOtpAuthUrl,
  decryptTotpSecret,
  encryptTotpSecret,
  generateTotpSecret,
  totpCodeForCounter,
  verifyTotpCode,
} = await import('../src/lib/totp.ts');

test('TOTP secrets encrypt and decrypt without storing plaintext', () => {
  const secret = generateTotpSecret();
  const encrypted = encryptTotpSecret(secret);

  assert.notEqual(encrypted, secret);
  assert.equal(decryptTotpSecret(encrypted), secret);
});

test('totpCodeForCounter matches the RFC 6238 SHA1 test vector shape', () => {
  const secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
  assert.equal(totpCodeForCounter(secret, 1), '287082');
});

test('verifyTotpCode accepts the current code and blocks counter replay', () => {
  const secret = generateTotpSecret();
  const nowMs = 60_000;
  const counter = Math.floor(nowMs / 1000 / 30);
  const code = totpCodeForCounter(secret, counter);

  const verified = verifyTotpCode(secret, code, { nowMs });
  assert.deepEqual(verified, { counter });
  assert.equal(
    verifyTotpCode(secret, code, { nowMs, minCounterExclusive: counter }),
    null,
  );
});

test('buildOtpAuthUrl includes issuer, email, and secret', () => {
  const secret = generateTotpSecret();
  const url = buildOtpAuthUrl({ email: 'Alice@Example.com', secret });

  assert.match(url, /^otpauth:\/\/totp\/Sisul%3Aalice%40example\.com\?/);
  assert.match(url, new RegExp(`secret=${secret}`));
  assert.match(url, /issuer=Sisul/);
});
