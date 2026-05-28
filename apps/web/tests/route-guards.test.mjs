/**
 * Tests for the pure-function route guards in src/lib/route-guards.ts.
 *
 * Run via `pnpm --filter=@tim/web test`. Uses node:test (built-in, no extra
 * dependency) and runs against the transpiled .d.ts-free JS shape via tsx.
 *
 * These are unit tests over rules that protect us in production:
 *   - admin trader id must look like a Prisma cuid (defence against unbounded
 *     ids reaching Prisma)
 *   - download filenames are sanitised to a safe character set so a malformed
 *     slug can never inject CR/LF into Content-Disposition
 *   - direct sign-in is locked off in production unless explicitly enabled
 *
 * Every one of these had a regression failure mode at audit time. Keep the
 * tests honest — a future PR that removes the production check should make
 * the suite go red.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  CUID_RE,
  directSignInAllowed,
  isLikelyCuid,
  safeFilenameFromSlug,
} from '../src/lib/route-guards.ts';

// ---- isLikelyCuid / CUID_RE -----------------------------------------------

test('isLikelyCuid accepts a typical cuid', () => {
  assert.ok(isLikelyCuid('clxabcdef1234567890ghijkl'));
});

test('isLikelyCuid rejects too-short ids', () => {
  assert.ok(!isLikelyCuid('c123'));
  assert.ok(!isLikelyCuid(''));
});

test('isLikelyCuid rejects ids with uppercase letters', () => {
  assert.ok(!isLikelyCuid('cABCDEFGHIJKLMNOPQRSTUVWX'));
});

test('isLikelyCuid rejects ids with non-alphanumeric chars', () => {
  assert.ok(!isLikelyCuid("clx'; DROP TABLE users;--"));
  assert.ok(!isLikelyCuid('clx abc def 1234567890gh'));
});

test('isLikelyCuid rejects ids without the leading c', () => {
  assert.ok(!isLikelyCuid('xlxabcdef1234567890ghijkl'));
});

test('CUID_RE has no global flag (regression: ::test() state)', () => {
  assert.equal(CUID_RE.flags, '');
});

// ---- safeFilenameFromSlug -------------------------------------------------

test('safeFilenameFromSlug passes through a clean slug unchanged', () => {
  assert.equal(safeFilenameFromSlug('demo-vega-edge'), 'demo-vega-edge');
});

test('safeFilenameFromSlug drops CRLF (header-injection guard)', () => {
  // The actual exploit: a slug containing CRLF could inject a second header
  // into Content-Disposition. The function must drop every byte outside
  // [a-z0-9-]. Dashes survive (they're in the allow-list), so "X-Injected"
  // becomes "x-injected" — the CRLF that would have actually injected a
  // header is what matters and is gone.
  const evil = 'demo\r\nX-Injected: 1';
  const cleaned = safeFilenameFromSlug(evil);
  assert.ok(!cleaned.includes('\r'), 'CR must be dropped');
  assert.ok(!cleaned.includes('\n'), 'LF must be dropped');
  assert.ok(!cleaned.includes(':'), 'colon must be dropped');
  assert.ok(!cleaned.includes(' '), 'space must be dropped');
  assert.equal(cleaned, 'demox-injected1');
});

test('safeFilenameFromSlug drops double quotes (Content-Disposition escape)', () => {
  const cleaned = safeFilenameFromSlug('demo"; rm -rf /; "x');
  assert.ok(!cleaned.includes('"'));
  assert.ok(!cleaned.includes(';'));
  assert.ok(!cleaned.includes(' '));
});

test('safeFilenameFromSlug normalises uppercase to lowercase', () => {
  assert.equal(safeFilenameFromSlug('DEMO-VEGA-EDGE'), 'demo-vega-edge');
});

test('safeFilenameFromSlug bounds length to 80 chars', () => {
  const huge = 'a'.repeat(500);
  assert.equal(safeFilenameFromSlug(huge).length, 80);
});

test('safeFilenameFromSlug falls back to "trader" on empty input', () => {
  assert.equal(safeFilenameFromSlug(''), 'trader');
  assert.equal(safeFilenameFromSlug('!!!'), 'trader');
});

// ---- directSignInAllowed --------------------------------------------------

test('directSignInAllowed is true in development by default', () => {
  assert.equal(
    directSignInAllowed({ nodeEnv: 'development', allowDirectSignIn: undefined }),
    true,
  );
});

test('directSignInAllowed is true in test/preview by default', () => {
  assert.equal(
    directSignInAllowed({ nodeEnv: 'test', allowDirectSignIn: undefined }),
    true,
  );
});

test('directSignInAllowed is FALSE in production by default', () => {
  // This is the load-bearing assertion. A future PR that accidentally
  // enables direct sign-in in production should fail this test.
  assert.equal(
    directSignInAllowed({ nodeEnv: 'production', allowDirectSignIn: undefined }),
    false,
  );
});

test('directSignInAllowed honours ALLOW_DIRECT_SIGNIN=1 in production', () => {
  assert.equal(
    directSignInAllowed({ nodeEnv: 'production', allowDirectSignIn: '1' }),
    true,
  );
});

test('directSignInAllowed rejects ambiguous truthy values', () => {
  // Strict equality: only the literal "1" enables it. "true", "yes",
  // "ALLOW_DIRECT_SIGNIN" as the value itself, etc. must NOT enable it,
  // so a copy-paste typo doesn't silently re-open the path.
  for (const val of ['true', 'yes', 'on', 'ALLOW', '0', '']) {
    assert.equal(
      directSignInAllowed({ nodeEnv: 'production', allowDirectSignIn: val }),
      false,
      `expected directSignInAllowed=false for "${val}"`,
    );
  }
});
