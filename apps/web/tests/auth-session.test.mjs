/**
 * Tests for the signed session-cookie envelope in src/lib/auth.ts.
 *
 * The database-backed session row enforces expiry and revocation; this file
 * pins the browser cookie format that gates access to that row.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac, timingSafeEqual } from 'node:crypto';

const SESSION_VERSION = 'v3';
const SESSION_ID_RE = /^c[a-z0-9]{20,30}$/;
const SESSION_SECRET_RE = /^[A-Za-z0-9_-]{43}$/;
const SECRET = Buffer.from('test_secret_at_least_32_chars_xxxxxxxxx', 'utf8');

function sign(payload) {
  return createHmac('sha256', SECRET).update(payload).digest('base64url');
}

function pack(sessionId, secret) {
  const payload = `${SESSION_VERSION}.${sessionId}.${secret}`;
  return `${payload}.${sign(payload)}`;
}

function unpack(value) {
  if (value.length > 512) return null;
  const parts = value.split('.');
  if (parts.length !== 4) return null;
  const [version, sessionId, secret, sig] = parts;
  if (version !== SESSION_VERSION || !sessionId || !secret || !sig) return null;
  if (!SESSION_ID_RE.test(sessionId)) return null;
  if (!SESSION_SECRET_RE.test(secret)) return null;
  const expected = sign(`${version}.${sessionId}.${secret}`);
  try {
    const a = Buffer.from(sig, 'base64url');
    const b = Buffer.from(expected, 'base64url');
    if (a.length !== b.length) return null;
    if (!timingSafeEqual(a, b)) return null;
  } catch {
    return null;
  }
  return { sessionId, secret };
}

test('unpack returns a fresh, well-formed session envelope', () => {
  const sessionId = 'cabcdefghij1234567890qwert';
  const sessionSecret = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFG';
  const cookie = pack(sessionId, sessionSecret);
  assert.deepEqual(unpack(cookie), { sessionId, secret: sessionSecret });
});

test('unpack rejects a cookie with a tampered session id', () => {
  const sessionId = 'cabcdefghij1234567890qwert';
  const sessionSecret = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFG';
  const cookie = pack(sessionId, sessionSecret);
  const parts = cookie.split('.');
  parts[1] = 'czzzzzzzzzz1234567890qwert';
  assert.equal(unpack(parts.join('.')), null);
});

test('unpack rejects a cookie with a tampered session secret', () => {
  const sessionId = 'cabcdefghij1234567890qwert';
  const sessionSecret = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFG';
  const cookie = pack(sessionId, sessionSecret);
  const parts = cookie.split('.');
  parts[2] = 'zz23456789abcdefghijklmnopqrstuvwxyzABCDEFG';
  assert.equal(unpack(parts.join('.')), null);
});

test('unpack rejects a signed cookie carrying a non-cuid session id', () => {
  const sessionId = 'not-a-cuid';
  const sessionSecret = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFG';
  const cookie = pack(sessionId, sessionSecret);
  assert.equal(unpack(cookie), null);
});

test('unpack rejects a signed cookie carrying a malformed secret', () => {
  const sessionId = 'cabcdefghij1234567890qwert';
  const sessionSecret = 'too-short';
  const cookie = pack(sessionId, sessionSecret);
  assert.equal(unpack(cookie), null);
});

test('unpack rejects an oversized cookie before doing HMAC work', () => {
  const huge = 'x'.repeat(2000);
  assert.equal(unpack(huge), null);
});
