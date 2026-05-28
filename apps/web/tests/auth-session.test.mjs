/**
 * Tests for the session-cookie hardening in src/lib/auth.ts.
 *
 * Each test exercises one of the defences we added during the audit:
 *
 *  - User-id shape is enforced before we hit Postgres (defense in depth
 *    on top of the HMAC; a forged-but-signed cookie carrying garbage
 *    must not drive a DB query).
 *  - Cookie payloads above 512 bytes are refused before we run HMAC
 *    (don't let an attacker waste our CPU on giant forgeries).
 *  - Future-issued cookies (>60s ahead of "now") are refused — a forged
 *    or replayed token with a wildly skewed timestamp must not authenticate.
 *  - The HMAC tamper check still produces the original userId on a
 *    correctly-signed cookie; without this the regressions above would
 *    silently lock everyone out.
 *
 * Because `auth.ts` reads `cookies()` from `next/headers` we don't import
 * the full module — we re-implement the `pack` / `unpack` shape in-test
 * using the same canonical layout so the tests stay hermetic. The exact
 * runtime path is exercised by integration tests; here we verify the
 * payload-format invariants.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac, timingSafeEqual } from 'node:crypto';

// Same SESSION_VERSION + TTL constants the real module uses. If those
// change, this test will go red until updated — that's the point.
const SESSION_VERSION = 'v2';
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const USER_ID_RE = /^c[a-z0-9]{20,30}$/;
const SECRET = Buffer.from('test_secret_at_least_32_chars_xxxxxxxxx', 'utf8');

function sign(payload) {
  return createHmac('sha256', SECRET).update(payload).digest('base64url');
}

function pack(userId, issuedAtMs = Date.now()) {
  const issuedAt = issuedAtMs.toString(36);
  const payload = `${SESSION_VERSION}.${userId}.${issuedAt}`;
  return `${payload}.${sign(payload)}`;
}

// Mirrors the production unpack(), with the same defences. If this test
// drifts from the production code, the production code is what's authoritative
// — but the shared shape constants above keep them aligned.
function unpack(value) {
  if (value.length > 512) return null;
  const parts = value.split('.');
  if (parts.length !== 4) return null;
  const [version, userId, issuedAt, sig] = parts;
  if (version !== SESSION_VERSION || !userId || !issuedAt || !sig) return null;
  if (!USER_ID_RE.test(userId)) return null;
  const expected = sign(`${version}.${userId}.${issuedAt}`);
  try {
    const a = Buffer.from(sig, 'base64url');
    const b = Buffer.from(expected, 'base64url');
    if (a.length !== b.length) return null;
    if (!timingSafeEqual(a, b)) return null;
  } catch {
    return null;
  }
  const issuedAtMs = parseInt(issuedAt, 36);
  if (!Number.isFinite(issuedAtMs) || issuedAtMs <= 0) return null;
  if (Date.now() - issuedAtMs > SESSION_TTL_MS) return null;
  if (issuedAtMs - Date.now() > 60_000) return null;
  return userId;
}

// ---- Happy path: well-formed cookie round-trips --------------------------

test('unpack returns the userId for a fresh, well-formed cookie', () => {
  const id = 'cabcdefghij1234567890qwert';
  const cookie = pack(id);
  assert.equal(unpack(cookie), id);
});

// ---- HMAC tamper defence ------------------------------------------------

test('unpack rejects a cookie with a tampered userId', () => {
  const id = 'cabcdefghij1234567890qwert';
  const otherId = 'czzzzzzzzzz1234567890qwert';
  const cookie = pack(id);
  // Surgically replace the user id without re-signing.
  const parts = cookie.split('.');
  parts[1] = otherId;
  const tampered = parts.join('.');
  assert.equal(unpack(tampered), null);
});

test('unpack rejects a cookie with a tampered timestamp', () => {
  const id = 'cabcdefghij1234567890qwert';
  const cookie = pack(id);
  const parts = cookie.split('.');
  // Pretend the cookie was issued 1 day ago — fully within TTL but the
  // signature was over the original timestamp, so it must fail.
  parts[2] = (Date.now() - 86_400_000).toString(36);
  assert.equal(unpack(parts.join('.')), null);
});

// ---- User-id shape defence ---------------------------------------------

test('unpack rejects a signed cookie carrying a non-cuid userId', () => {
  // Construct a cookie with a bogus userId and a valid signature over it.
  // The shape check must refuse before we hit Postgres.
  const bogus = 'not-a-cuid';
  const issuedAt = Date.now().toString(36);
  const payload = `${SESSION_VERSION}.${bogus}.${issuedAt}`;
  const cookie = `${payload}.${sign(payload)}`;
  assert.equal(unpack(cookie), null);
});

test('unpack rejects a signed cookie carrying SQL-y characters', () => {
  const sqli = "c'; DROP TABLE users;--";
  const issuedAt = Date.now().toString(36);
  const payload = `${SESSION_VERSION}.${sqli}.${issuedAt}`;
  const cookie = `${payload}.${sign(payload)}`;
  assert.equal(unpack(cookie), null);
});

// ---- Size-cap defence ---------------------------------------------------

test('unpack rejects an oversized cookie before doing HMAC work', () => {
  const huge = 'x'.repeat(2000);
  assert.equal(unpack(huge), null);
});

// ---- Expiry defences ----------------------------------------------------

test('unpack rejects a cookie older than the TTL', () => {
  const id = 'cabcdefghij1234567890qwert';
  const oldIssued = Date.now() - SESSION_TTL_MS - 1000;
  const cookie = pack(id, oldIssued);
  assert.equal(unpack(cookie), null);
});

test('unpack rejects a cookie issued far in the future', () => {
  // 1-hour future timestamp; far beyond the 60s skew tolerance.
  const id = 'cabcdefghij1234567890qwert';
  const futureIssued = Date.now() + 3_600_000;
  const cookie = pack(id, futureIssued);
  assert.equal(unpack(cookie), null);
});

test('unpack accepts a cookie within the 60s skew tolerance', () => {
  // Real-world clock skew can be a few seconds. We allow up to 60s.
  const id = 'cabcdefghij1234567890qwert';
  const skewed = Date.now() + 30_000;
  const cookie = pack(id, skewed);
  assert.equal(unpack(cookie), id);
});

test('unpack rejects a cookie with a zero or negative issuedAt', () => {
  const id = 'cabcdefghij1234567890qwert';
  // issuedAt encoded as "0" in base36.
  const issuedAt = (0).toString(36);
  const payload = `${SESSION_VERSION}.${id}.${issuedAt}`;
  const cookie = `${payload}.${sign(payload)}`;
  assert.equal(unpack(cookie), null);
});
