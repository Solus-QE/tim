/**
 * Cross-language golden test for the verification chain ordering.
 *
 * The Python engine sorts imported trades by (executed_at asc, alpaca_exec_id
 * asc with missing == "", original input index asc) before it builds the hash
 * chain. The web onboarding route MUST sort identically before persisting
 * `chain_index`, or the stored index → hash mapping drifts from what the
 * engine signed. `sortTradesForChain` is the single shared implementation;
 * this pins its behavior so a future edit that diverges from the engine goes
 * red here.
 *
 * Run via `pnpm --filter=@tim/web test` (node:test + tsx).
 *
 * The fixture deliberately exercises every branch of the comparator:
 *   - different timestamps (primary key)
 *   - same timestamp, different non-empty exec ids (secondary key)
 *   - null exec id sorting before any non-empty id ("" < "A")
 *   - two null-exec-id rows on the same timestamp falling back to input order
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { sortTradesForChain } from '../src/lib/trade-ordering.ts';

// Each trade is tagged via `instrument` ("T0".."T5") so we can assert the
// exact resulting order independent of the sort-key fields.
const FIXTURE = [
  { instrument: 'T0', executed_at: '2024-01-02T10:00:00Z', alpaca_exec_id: 'X2' },
  { instrument: 'T1', executed_at: '2024-01-01T10:00:00Z', alpaca_exec_id: 'B' },
  { instrument: 'T2', executed_at: '2024-01-01T10:00:00Z', alpaca_exec_id: 'A' },
  { instrument: 'T3', executed_at: '2024-01-01T10:00:00Z', alpaca_exec_id: null },
  { instrument: 'T4', executed_at: '2024-01-01T10:00:00Z', alpaca_exec_id: null },
  { instrument: 'T5', executed_at: '2024-01-02T10:00:00Z', alpaca_exec_id: 'X1' },
];

test('sortTradesForChain matches the engine ordering exactly', () => {
  const order = sortTradesForChain(FIXTURE).map((t) => t.instrument);
  // 2024-01-01 group first (T3,T4 null → input order, then "A"=T2, then "B"=T1),
  // then 2024-01-02 group (X1=T5 before X2=T0).
  assert.deepEqual(order, ['T3', 'T4', 'T2', 'T1', 'T5', 'T0']);
});

test('sortTradesForChain treats a missing alpaca_exec_id like an empty string', () => {
  // "" sorts before any non-empty id, regardless of whether the field is
  // null or simply absent.
  const input = [
    { instrument: 'has-id', executed_at: '2024-03-01T00:00:00Z', alpaca_exec_id: 'A' },
    { instrument: 'absent', executed_at: '2024-03-01T00:00:00Z' },
    { instrument: 'null', executed_at: '2024-03-01T00:00:00Z', alpaca_exec_id: null },
  ];
  const order = sortTradesForChain(input).map((t) => t.instrument);
  // Both empty-id rows precede the non-empty one; they keep input order.
  assert.deepEqual(order, ['absent', 'null', 'has-id']);
});

test('sortTradesForChain does not mutate its input', () => {
  const before = FIXTURE.map((t) => t.instrument);
  sortTradesForChain(FIXTURE);
  const after = FIXTURE.map((t) => t.instrument);
  assert.deepEqual(after, before);
});
