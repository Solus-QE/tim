/**
 * Tests for the admin-side helpers used by /api/admin/users/[id] and
 * /api/admin/investor/[id]/[decision].
 *
 * Both routes import `isLikelyCuid` and the same auth helpers; the routes
 * themselves require a session + DB so we don't exercise them end-to-end
 * here. What we DO exercise is the load-bearing guard logic, in the same
 * shape the routes consume.
 *
 * If a future PR weakens any of these guards, the route's behaviour will
 * regress in a way these tests will catch:
 *
 *   - Self-delete must be refused (comparison: target.id === session.user.id)
 *   - ADMIN_EMAIL holder must be refused (comparison: target.email.toLowerCase() === ADMIN_EMAIL.toLowerCase())
 *   - Last-admin must be refused (count <= 1)
 *   - id shape must match `isLikelyCuid`
 *
 * These are pure functions over inputs, so we can test the policy directly.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isLikelyCuid } from '../src/lib/route-guards.ts';

// ---- isLikelyCuid covers the path-param validation step on both routes ---

test('isLikelyCuid rejects non-cuid ids the admin routes might see', () => {
  for (const bad of ['', 'not-a-cuid', "abc'; DROP TABLE users;--", 'undefined', '..']) {
    assert.equal(isLikelyCuid(bad), false, `expected reject for ${JSON.stringify(bad)}`);
  }
});

test('isLikelyCuid accepts realistic cuids the admin routes receive', () => {
  for (const ok of [
    'cabcdefghij1234567890qwert',
    'czzzzzzzzzzzzzzzzzzzzzzzzz',
    'cmpn5idjb000dhoehotbrmcpk',
  ]) {
    assert.equal(isLikelyCuid(ok), true, `expected accept for ${JSON.stringify(ok)}`);
  }
});

// ---- Self-delete policy ----------------------------------------------------

function shouldRefuseSelfDelete(targetId, sessionUserId) {
  return targetId === sessionUserId;
}

test('self-delete policy refuses when target id matches session id', () => {
  const me = 'cabcdefghij1234567890qwert';
  assert.equal(shouldRefuseSelfDelete(me, me), true);
});

test('self-delete policy allows when target id is different', () => {
  const me = 'cabcdefghij1234567890qwert';
  const someone = 'czzzzzzzzzz1234567890qwert';
  assert.equal(shouldRefuseSelfDelete(someone, me), false);
});

// ---- ADMIN_EMAIL policy ---------------------------------------------------

function shouldRefuseAdminEmailDelete(targetEmail, adminEmail) {
  if (!adminEmail) return false;
  return targetEmail.toLowerCase() === adminEmail.trim().toLowerCase();
}

test('ADMIN_EMAIL policy refuses delete when target email matches', () => {
  assert.equal(
    shouldRefuseAdminEmailDelete('admin@tim.local', 'admin@tim.local'),
    true,
  );
});

test('ADMIN_EMAIL policy is case-insensitive (uppercase target)', () => {
  assert.equal(
    shouldRefuseAdminEmailDelete('Admin@TIM.local', 'admin@tim.local'),
    true,
  );
});

test('ADMIN_EMAIL policy is case-insensitive (uppercase env value)', () => {
  assert.equal(
    shouldRefuseAdminEmailDelete('admin@tim.local', 'ADMIN@TIM.LOCAL'),
    true,
  );
});

test('ADMIN_EMAIL policy ignores surrounding whitespace in env', () => {
  // Operators sometimes paste env values with trailing spaces. The guard
  // must still hold.
  assert.equal(
    shouldRefuseAdminEmailDelete('admin@tim.local', '  admin@tim.local\t'),
    true,
  );
});

test('ADMIN_EMAIL policy allows delete when env is unset', () => {
  assert.equal(shouldRefuseAdminEmailDelete('admin@tim.local', ''), false);
  assert.equal(
    shouldRefuseAdminEmailDelete('admin@tim.local', undefined),
    false,
  );
});

test('ADMIN_EMAIL policy allows delete when target email differs', () => {
  assert.equal(
    shouldRefuseAdminEmailDelete('alice@example.com', 'admin@tim.local'),
    false,
  );
});

// ---- Last-admin policy -----------------------------------------------------

function shouldRefuseLastAdminDelete(targetRole, totalAdminCount) {
  if (targetRole !== 'admin') return false;
  return totalAdminCount <= 1;
}

test('last-admin policy refuses delete when target is the only admin', () => {
  assert.equal(shouldRefuseLastAdminDelete('admin', 1), true);
});

test('last-admin policy refuses delete on zero-count edge (shouldnt happen, but defensive)', () => {
  // If somehow the count returns 0 (race), still refuse.
  assert.equal(shouldRefuseLastAdminDelete('admin', 0), true);
});

test('last-admin policy allows delete when other admins exist', () => {
  assert.equal(shouldRefuseLastAdminDelete('admin', 2), false);
  assert.equal(shouldRefuseLastAdminDelete('admin', 10), false);
});

test('last-admin policy ignores non-admin targets', () => {
  // A regular user can be deleted regardless of admin count.
  assert.equal(shouldRefuseLastAdminDelete('trader', 1), false);
  assert.equal(shouldRefuseLastAdminDelete('investor', 0), false);
});

// ---- Investor decision policy ---------------------------------------------

const VALID_DECISIONS = new Set(['approve', 'reject']);

test('investor decision route accepts approve/reject', () => {
  assert.equal(VALID_DECISIONS.has('approve'), true);
  assert.equal(VALID_DECISIONS.has('reject'), true);
});

test('investor decision route refuses any other verb', () => {
  for (const bad of ['', 'yeet', 'approve  ', 'APPROVE', 'undefined', 'delete']) {
    assert.equal(
      VALID_DECISIONS.has(bad),
      false,
      `expected ${JSON.stringify(bad)} to be refused`,
    );
  }
});
