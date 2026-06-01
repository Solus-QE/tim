/**
 * Tests for the magic-link token verifier. The database-backed single-use
 * guarantee lives in Prisma's unique `magic_link_consumed.signatureHash`
 * constraint; these tests keep the HMAC, expiry, and persisted-marker shape
 * pinned without needing a live database.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.AUTH_SECRET = 'test_secret_at_least_32_chars_xxxxxxxxx';

const {
  consumeMagicLinkToken,
  issueMagicLinkToken,
  verifyMagicLinkToken,
} = await import('../src/lib/magic-link.ts');

test('verifyMagicLinkToken accepts a fresh signed token', () => {
  const token = issueMagicLinkToken('Alice@Example.COM ', 'investor');
  const verified = verifyMagicLinkToken(token);

  assert.ok(verified);
  assert.equal(verified.email, 'alice@example.com');
  assert.equal(verified.role, 'investor');
  assert.match(verified.signatureHash, /^[a-f0-9]{64}$/);
  assert.ok(verified.expiresAt instanceof Date);
});

test('verifyMagicLinkToken rejects tampered payloads', () => {
  const token = issueMagicLinkToken('alice@example.com', 'trader');
  const parts = token.split('.');
  parts[2] = 'investor';

  assert.equal(verifyMagicLinkToken(parts.join('.')), null);
});

test('verifyMagicLinkToken rejects expired and far-future tokens', () => {
  const token = issueMagicLinkToken('alice@example.com', 'trader');
  const now = Date.now();

  assert.equal(verifyMagicLinkToken(token, now + 16 * 60 * 1000), null);
  assert.equal(verifyMagicLinkToken(token, now - 2 * 60 * 1000), null);
});

test('consumeMagicLinkToken persists only the token signature hash', async () => {
  const token = issueMagicLinkToken('alice@example.com', 'trader');
  const verified = verifyMagicLinkToken(token);
  assert.ok(verified);

  let persisted;
  const fakeDb = {
    magicLinkConsumed: {
      async create(args) {
        persisted = args.data;
        return { id: 'cmagiclinktest1234567890' };
      },
    },
  };

  await consumeMagicLinkToken(fakeDb, verified);

  const rawSignature = token.split('.')[4];
  assert.equal(persisted.signatureHash, verified.signatureHash);
  assert.notEqual(persisted.signatureHash, rawSignature);
  assert.deepEqual(persisted.expiresAt, verified.expiresAt);
});
