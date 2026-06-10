/**
 * Tests for the pure contact-message helpers in src/lib/contact.ts.
 *
 * Run via `pnpm --filter=@tim/web test`. Uses node:test via tsx, same as the
 * other suites.
 *
 * These rules protect the contact pipeline end to end:
 *   - the topic guard is what the /contact page and admin filter trust to
 *     reject arbitrary query-string values before they reach Prisma
 *   - the control-character strip is the storage-side defense that keeps
 *     log/terminal escape sequences and CSV junk out of contact_messages,
 *     while deliberately preserving newlines so multi-line messages survive
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  CONTACT_MESSAGE_MAX,
  CONTACT_TOPICS,
  isContactTopic,
  stripControlChars,
} from '../src/lib/contact.ts';

// ---- isContactTopic ---------------------------------------------------------

test('isContactTopic accepts every declared topic', () => {
  for (const topic of CONTACT_TOPICS) {
    assert.ok(isContactTopic(topic), `expected ${topic} to be accepted`);
  }
});

test('isContactTopic is case-sensitive', () => {
  assert.ok(!isContactTopic('Privacy'));
  assert.ok(!isContactTopic('GENERAL'));
});

test('isContactTopic rejects unknown and empty strings', () => {
  assert.ok(!isContactTopic('sales'));
  assert.ok(!isContactTopic(''));
  assert.ok(!isContactTopic('privacy '));
});

test('isContactTopic rejects non-strings', () => {
  assert.ok(!isContactTopic(null));
  assert.ok(!isContactTopic(undefined));
  assert.ok(!isContactTopic(42));
  assert.ok(!isContactTopic(['privacy']));
});

// ---- stripControlChars ------------------------------------------------------

test('stripControlChars removes NUL, vertical tab and DEL', () => {
  assert.equal(stripControlChars('a\x00b\x0Bc\x7Fd'), 'abcd');
});

test('stripControlChars removes ANSI escape introducer', () => {
  assert.equal(stripControlChars('\x1B[31mred\x1B[0m'), '[31mred[0m');
});

test('stripControlChars preserves newlines, carriage returns and tabs', () => {
  assert.equal(stripControlChars('line one\nline two\r\n\tindented'), 'line one\nline two\r\n\tindented');
});

test('stripControlChars leaves ordinary text untouched', () => {
  const msg = 'Hello, I have a privacy question about my data.';
  assert.equal(stripControlChars(msg), msg);
});

// ---- CONTACT_MESSAGE_MAX ----------------------------------------------------

test('message cap matches the documented limit', () => {
  assert.equal(CONTACT_MESSAGE_MAX, 2000);
});
