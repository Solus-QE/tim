/**
 * Tests for the client-side high-watermark fee helper in
 * src/lib/performance-fee.ts. This mirrors the engine's authoritative Python
 * (apps/engine/engine/mirror/fees.py + tests/test_fees.py) — these cases are
 * deliberately the same properties, so if the TS copy drifts from the Python
 * source of truth, this suite goes red.
 *
 * Run via `pnpm --filter=@tim/web test` (node:test + tsx).
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { highWatermarkFee } from '../src/lib/performance-fee.ts';

// Dollar-level tolerance — generous enough for float noise, tight enough to
// catch a real arithmetic error.
const approx = (a, b, eps = 0.01) =>
  assert.ok(Math.abs(a - b) <= eps, `expected ${a} ≈ ${b} (±${eps})`);

test('no profit → no fee; net equals gross', () => {
  const r = highWatermarkFee([100000, 99000, 100000], 0.2, 100000);
  approx(r.totalFee, 0);
  approx(r.netEnding, 100000);
  approx(r.netReturn, 0);
  r.netCurve.forEach((n, i) => approx(n, [100000, 99000, 100000][i]));
});

test('single up-leg charges share of profit', () => {
  const r = highWatermarkFee([110000], 0.2, 100000);
  approx(r.totalFee, 2000);
  approx(r.netEnding, 108000);
  approx(r.grossReturn, 0.1);
  approx(r.netReturn, 0.08); // (1 - 0.20) * gross
  approx(r.effectiveFeeRate, 0.2);
});

test('recovery toward a prior peak is fee-free (never pay twice)', () => {
  // Up to 110k (fee on 10k), down to 95k, back to 108k — 108k < 110k HWM, so
  // no additional fee.
  const r = highWatermarkFee([110000, 95000, 108000], 0.2, 100000);
  approx(r.totalFee, 2000);
  approx(r.cumulativeFee[1], 2000);
  approx(r.cumulativeFee[2], 2000); // unchanged across the partial recovery
  approx(r.netEnding, 106000); // 108k gross - 2k already taken
});

test('a new high charges only the increment above the HWM', () => {
  // ...then up to 115k: charge 20% of (115k - 110k) = 1,000 more. Total 3,000.
  const r = highWatermarkFee([110000, 95000, 108000, 115000], 0.2, 100000);
  approx(r.totalFee, 3000);
  approx(r.netEnding, 112000);
});

test('monotonic climb equals share of total profit', () => {
  const r = highWatermarkFee([105000, 112000, 130000], 0.25, 100000);
  approx(r.totalFee, 7500); // 25% of 30k
  approx(r.effectiveFeeRate, 0.25);
});

test('fee_share boundaries', () => {
  approx(highWatermarkFee([120000], 0, 100000).totalFee, 0);
  approx(highWatermarkFee([120000], 1, 100000).totalFee, 20000);
});

test('empty curve is a no-op', () => {
  const r = highWatermarkFee([], 0.2, 50000);
  approx(r.totalFee, 0);
  approx(r.netEnding, 50000);
  assert.deepEqual(r.netCurve, []);
});
