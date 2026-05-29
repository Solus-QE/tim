/**
 * Tests for the admin-side guards used by /api/admin/users/[id] and
 * /api/admin/investor/[id]/[decision].
 *
 * The routes themselves require a session + DB so we don't exercise them
 * end-to-end here. What we DO exercise is the load-bearing guard logic —
 * and, importantly, the SAME functions the routes import. These predicates
 * used to be inlined in the routes and copied into this test; they now live
 * in src/lib/route-guards.ts so the route and this test share one canonical
 * definition. A future PR that weakens a guard changes the function both
 * the route and these assertions call, so the regression cannot hide.
 *
 *   - Self-delete must be refused (isSelfTarget)
 *   - ADMIN_EMAIL holder must be refused (isConfiguredAdminEmail)
 *   - Last-admin must be refused (wouldRemoveLastAdmin)
 *   - Decision verb must be approve|reject (isValidAdminDecision)
 *   - id shape must match isLikelyCuid
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  isConfiguredAdminEmail,
  isLikelyCuid,
  isSelfTarget,
  isValidAdminDecision,
  wouldRemoveLastAdmin,
} from '../src/lib/route-guards.ts';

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

test('isSelfTarget is true when target id matches session id', () => {
  const me = 'cabcdefghij1234567890qwert';
  assert.equal(isSelfTarget(me, me), true);
});

test('isSelfTarget is false when target id is different', () => {
  const me = 'cabcdefghij1234567890qwert';
  const someone = 'czzzzzzzzzz1234567890qwert';
  assert.equal(isSelfTarget(someone, me), false);
});

// ---- ADMIN_EMAIL policy ---------------------------------------------------

test('isConfiguredAdminEmail is true when target email matches', () => {
  assert.equal(isConfiguredAdminEmail('admin@tim.local', 'admin@tim.local'), true);
});

test('isConfiguredAdminEmail is case-insensitive (uppercase target)', () => {
  assert.equal(isConfiguredAdminEmail('Admin@TIM.local', 'admin@tim.local'), true);
});

test('isConfiguredAdminEmail is case-insensitive (uppercase env value)', () => {
  assert.equal(isConfiguredAdminEmail('admin@tim.local', 'ADMIN@TIM.LOCAL'), true);
});

test('isConfiguredAdminEmail ignores surrounding whitespace in env', () => {
  // Operators sometimes paste env values with trailing spaces. The guard
  // must still hold.
  assert.equal(isConfiguredAdminEmail('admin@tim.local', '  admin@tim.local\t'), true);
});

test('isConfiguredAdminEmail is false when env is unset', () => {
  assert.equal(isConfiguredAdminEmail('admin@tim.local', ''), false);
  assert.equal(isConfiguredAdminEmail('admin@tim.local', undefined), false);
  assert.equal(isConfiguredAdminEmail('admin@tim.local', null), false);
});

test('isConfiguredAdminEmail is false when env is whitespace-only', () => {
  assert.equal(isConfiguredAdminEmail('admin@tim.local', '   '), false);
});

test('isConfiguredAdminEmail is false when target email differs', () => {
  assert.equal(isConfiguredAdminEmail('alice@example.com', 'admin@tim.local'), false);
});

// ---- Last-admin policy -----------------------------------------------------

test('wouldRemoveLastAdmin is true when target is the only admin', () => {
  assert.equal(wouldRemoveLastAdmin('admin', 1), true);
});

test('wouldRemoveLastAdmin is true on the zero-count edge (defensive)', () => {
  // If somehow the count returns 0 (race), still refuse.
  assert.equal(wouldRemoveLastAdmin('admin', 0), true);
});

test('wouldRemoveLastAdmin is false when other admins exist', () => {
  assert.equal(wouldRemoveLastAdmin('admin', 2), false);
  assert.equal(wouldRemoveLastAdmin('admin', 10), false);
});

test('wouldRemoveLastAdmin ignores non-admin targets', () => {
  // A regular user can be deleted regardless of admin count.
  assert.equal(wouldRemoveLastAdmin('trader', 1), false);
  assert.equal(wouldRemoveLastAdmin('investor', 0), false);
});

// ---- Investor decision policy ---------------------------------------------

test('isValidAdminDecision accepts approve/reject', () => {
  assert.equal(isValidAdminDecision('approve'), true);
  assert.equal(isValidAdminDecision('reject'), true);
});

test('isValidAdminDecision refuses any other verb', () => {
  for (const bad of ['', 'yeet', 'approve  ', 'APPROVE', 'undefined', 'delete']) {
    assert.equal(
      isValidAdminDecision(bad),
      false,
      `expected ${JSON.stringify(bad)} to be refused`,
    );
  }
});
