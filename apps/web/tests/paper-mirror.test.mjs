/**
 * Tests for the paper mirror-seeding scaler in src/lib/paper-mirror.ts.
 *
 * The invariant under test: seeding a new investor mirror with the desk's
 * scaled fill history makes the mirror ledger equal `desk x ratio`, so the
 * stored (trader_realized x ratio) realized PnL equals the mirror's own FIFO
 * realized and the derived snapshot reconciles
 * (equity - startingEquity === realizedPnl + unrealizedPnl) even for an
 * investor who joins after the desk already has open positions.
 *
 * Run via `pnpm --filter=@tim/web test` (node:test + tsx).
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Prisma } from '@tim/db';

import { mirrorRatio, scaleDeskFillToMirror, seedMirrorFills } from '../src/lib/paper-mirror.ts';
import { derivePaperAccount } from '../src/lib/paper.ts';

const D = (v) => new Prisma.Decimal(v);
const approx = (a, b, eps = 0.005) =>
  assert.ok(Math.abs(a - b) <= eps, `expected ${a} ≈ ${b} (±${eps})`);

function deskFill(id, side, qty, price, realized) {
  return {
    id,
    symbol: 'AAPL',
    side,
    qty: D(qty),
    price: D(price),
    realizedPnlUsd: D(realized),
    filledAt: new Date(`2026-01-0${id}T15:00:00Z`),
    source: 'mock',
  };
}

const toLedger = (s) => ({
  symbol: s.symbol,
  side: s.side,
  qty: Number(s.qty),
  price: Number(s.price),
  realizedPnlUsd: Number(s.realizedPnlUsd),
});

test('mirrorRatio is allocation / desk starting equity', () => {
  assert.equal(mirrorRatio(50000, 100000).toString(), '0.5');
  assert.equal(mirrorRatio('25000', '100000').toString(), '0.25');
});

test('mirrorRatio guards a zero desk equity (no divide-by-zero)', () => {
  assert.equal(mirrorRatio(50000, 0).toString(), '0');
});

test('scaleDeskFillToMirror scales qty + realized, preserves price/side/origin', () => {
  const m = scaleDeskFillToMirror(deskFill('1', 'sell', 8, '214.81', '-2.96'), D('0.5'));
  assert.equal(m.qty.toString(), '4');
  assert.equal(m.realizedPnlUsd.toString(), '-1.48');
  assert.equal(m.price.toString(), '214.81'); // price is NOT scaled
  assert.equal(m.side, 'sell');
  assert.equal(m.originFillId, '1');
  assert.equal(m.source, 'mock');
});

test('quantization matches the engine (8dp qty, 2dp usd, round-half-even)', () => {
  // ratio = 1/3 exercises rounding on both qty and usd.
  const m = scaleDeskFillToMirror(deskFill('1', 'sell', 1, '100.00', '-1.00'), D(1).div(3));
  assert.equal(m.qty.toString(), '0.33333333'); // 8dp
  assert.equal(m.realizedPnlUsd.toString(), '-0.33'); // 2dp
});

test('seeded mid-stream mirror reconciles equity with realized + unrealized', () => {
  // Desk traded BEFORE the investor joined: buy 10, buy 10, sell 8 (realized -2.96).
  const desk = [
    deskFill('1', 'buy', 10, '215.18', '0'),
    deskFill('2', 'buy', 10, '215.01', '0'),
    deskFill('3', 'sell', 8, '214.81', '-2.96'),
  ];
  const ratio = mirrorRatio(50000, 100000); // 0.5
  const seeds = seedMirrorFills(desk, ratio);

  // Mirror is exactly desk x 0.5.
  assert.deepEqual(
    seeds.map((s) => s.qty.toString()),
    ['5', '5', '4'],
  );

  const snap = derivePaperAccount(50000, seeds.map(toLedger));
  // The seed makes stored (trader x ratio) realized equal the mirror's own FIFO
  // realized, so the snapshot ties out exactly.
  approx(snap.equity - snap.startingEquity, snap.realizedPnl + snap.unrealizedPnl);
  approx(snap.realizedPnl, -1.48);
});
