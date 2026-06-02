/**
 * Tests for the paper-account snapshot derivation in src/lib/paper.ts. This is
 * the display-only view (positions / cash / equity / PnL) derived from the
 * PaperFill ledger. The authoritative Decimal math lives in the engine
 * (apps/engine/engine/paper/sim.py); this pins the TS view's invariants.
 *
 * Key invariant: equity - startingEquity === realizedPnl + unrealizedPnl.
 *
 * Run via `pnpm --filter=@tim/web test` (node:test + tsx).
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { derivePaperAccount, derivePaperEquityCurve } from '../src/lib/paper.ts';

const approx = (a, b, eps = 0.01) =>
  assert.ok(Math.abs(a - b) <= eps, `expected ${a} ≈ ${b} (±${eps})`);

const invariant = (s) => approx(s.equity - s.startingEquity, s.realizedPnl + s.unrealizedPnl);

test('empty ledger is a no-op: equity equals starting, no positions', () => {
  const s = derivePaperAccount(100000, []);
  approx(s.equity, 100000);
  approx(s.cash, 100000);
  approx(s.totalReturn, 0);
  assert.equal(s.positions.length, 0);
  assert.equal(s.fillCount, 0);
  invariant(s);
});

test('a buy moves cash into a position, marked at the fill price (no unrealized yet)', () => {
  const s = derivePaperAccount(100000, [
    { symbol: 'AAPL', side: 'buy', qty: 100, price: 200, realizedPnlUsd: 0 },
  ]);
  approx(s.cash, 80000);
  assert.equal(s.positions.length, 1);
  approx(s.positions[0].qty, 100);
  approx(s.positions[0].avgPrice, 200);
  approx(s.marketValue, 20000);
  approx(s.unrealizedPnl, 0);
  approx(s.equity, 100000);
  approx(s.totalReturn, 0);
  invariant(s);
});

test('partial sell books stored realized PnL and marks the remainder at the last price', () => {
  const s = derivePaperAccount(100000, [
    { symbol: 'AAPL', side: 'buy', qty: 100, price: 200, realizedPnlUsd: 0 },
    { symbol: 'AAPL', side: 'sell', qty: 40, price: 210, realizedPnlUsd: 400 }, // 40 * (210-200)
  ]);
  approx(s.cash, 88400); // 100000 - 20000 + 8400
  approx(s.positions[0].qty, 60);
  approx(s.positions[0].avgPrice, 200);
  approx(s.unrealizedPnl, 600); // 60 * (210-200)
  approx(s.realizedPnl, 400);
  approx(s.equity, 101000);
  approx(s.totalReturn, 0.01);
  invariant(s);
});

test('a full round trip closes the position; equity reflects realized PnL', () => {
  const s = derivePaperAccount(50000, [
    { symbol: 'MSFT', side: 'buy', qty: 10, price: 400, realizedPnlUsd: 0 },
    { symbol: 'MSFT', side: 'sell', qty: 10, price: 440, realizedPnlUsd: 400 },
  ]);
  assert.equal(s.positions.length, 0);
  approx(s.marketValue, 0);
  approx(s.cash, 50400);
  approx(s.realizedPnl, 400);
  approx(s.equity, 50400);
  approx(s.totalReturn, 400 / 50000);
  invariant(s);
});

test('positions sort by descending market value', () => {
  const s = derivePaperAccount(1_000_000, [
    { symbol: 'SMALL', side: 'buy', qty: 1, price: 50, realizedPnlUsd: 0 },
    { symbol: 'BIG', side: 'buy', qty: 100, price: 500, realizedPnlUsd: 0 },
  ]);
  assert.equal(s.positions[0].symbol, 'BIG');
  assert.equal(s.positions[1].symbol, 'SMALL');
  invariant(s);
});

// --- equity curve ----------------------------------------------------------

const T1 = '2026-01-02T15:30:00Z';
const T2 = '2026-01-03T15:30:00Z';

test('equity curve is empty when there are no fills', () => {
  assert.deepEqual(derivePaperEquityCurve(100000, []), []);
});

test('a buy leaves equity at the starting value (cash out, market value in)', () => {
  const c = derivePaperEquityCurve(100000, [
    { symbol: 'AAPL', side: 'buy', qty: 100, price: 200, realizedPnlUsd: 0, filledAt: T1 },
  ]);
  assert.equal(c.length, 1);
  approx(c[0].equity, 100000);
  assert.equal(c[0].at, T1);
});

test('a full round trip ends at starting + realized; points carry timestamps in order', () => {
  const c = derivePaperEquityCurve(100000, [
    { symbol: 'AAPL', side: 'buy', qty: 100, price: 200, realizedPnlUsd: 0, filledAt: T1 },
    { symbol: 'AAPL', side: 'sell', qty: 100, price: 210, realizedPnlUsd: 1000, filledAt: T2 },
  ]);
  assert.equal(c.length, 2);
  approx(c[0].equity, 100000); // after the buy
  approx(c[1].equity, 101000); // cash 101000, no position
  approx(c[1].realizedPnl, 1000);
  assert.deepEqual([c[0].at, c[1].at], [T1, T2]);
});

test('partial sell marks the remainder at the last fill price', () => {
  const c = derivePaperEquityCurve(100000, [
    { symbol: 'AAPL', side: 'buy', qty: 100, price: 200, realizedPnlUsd: 0, filledAt: T1 },
    { symbol: 'AAPL', side: 'sell', qty: 40, price: 210, realizedPnlUsd: 400, filledAt: T2 },
  ]);
  // cash 88400 + 60 @ 210 = 12600  ->  101000
  approx(c[1].equity, 101000);
  approx(c[1].realizedPnl, 400);
});
