/**
 * Tests for the shared CSV escaping in src/lib/csv.ts.
 *
 * Run via `pnpm --filter=@tim/web test`. Uses node:test via tsx, same as the
 * other suites.
 *
 * Two admin export routes (waitlist and contact messages) depend on this one
 * function for both defenses:
 *   - formula defanging: a user-controlled cell must never execute when the
 *     downloading admin opens the CSV in Excel/Google Sheets
 *   - RFC 4180 quoting: commas, quotes and newlines in a field must not break
 *     the row structure (contact messages are multi-line free text)
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { FORMULA_PREFIX, escapeCsvField } from '../src/lib/csv.ts';

// ---- formula defanging ------------------------------------------------------

test('defangs the four classic formula prefixes', () => {
  assert.equal(escapeCsvField('=SUM(A1:A9)'), "'=SUM(A1:A9)");
  assert.equal(escapeCsvField('+1+1'), "'+1+1");
  assert.equal(escapeCsvField('-1-1'), "'-1-1");
  assert.equal(escapeCsvField('@SUM(A1)'), "'@SUM(A1)");
});

test('defangs tab and CR starts (quoted because they also trip RFC 4180)', () => {
  // Leading tab keeps the quote prefix; the field is not otherwise quoted
  // because tab is not an RFC 4180 special character.
  assert.equal(escapeCsvField('\tcmd'), "'\tcmd");
  // Leading CR is defanged AND quoted, since CR breaks row structure.
  assert.equal(escapeCsvField('\rcmd'), '"\'\rcmd"');
});

test('FORMULA_PREFIX only matches at the start', () => {
  assert.ok(!FORMULA_PREFIX.test('a=b'));
  assert.ok(FORMULA_PREFIX.test('=b'));
});

// ---- RFC 4180 quoting ---------------------------------------------------------

test('quotes fields containing commas', () => {
  assert.equal(escapeCsvField('hello, world'), '"hello, world"');
});

test('quotes and doubles embedded quotes', () => {
  assert.equal(escapeCsvField('she said "hi"'), '"she said ""hi"""');
});

test('quotes fields containing newlines (multi-line messages)', () => {
  assert.equal(escapeCsvField('line one\nline two'), '"line one\nline two"');
});

test('plain fields pass through unchanged', () => {
  assert.equal(escapeCsvField('plain text'), 'plain text');
  assert.equal(escapeCsvField('user@example.com'), 'user@example.com');
});

// ---- null handling ------------------------------------------------------------

test('null and undefined become the empty string', () => {
  assert.equal(escapeCsvField(null), '');
  assert.equal(escapeCsvField(undefined), '');
});
