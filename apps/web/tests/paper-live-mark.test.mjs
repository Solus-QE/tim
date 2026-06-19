/**
 * Tests for the live-mark overlay added to derivePaperAccount in src/lib/paper.ts.
 *
 * When a `markPrices` map (symbol -> live Massive quote) is supplied, open
 * positions are marked at the live price for real-time unrealized PnL; cash and
 * realized PnL are never affected, and unmarked symbols fall back to the last
 * fill price. Key invariant holds throughout:
 *   equity - startingEquity === realizedPnl + unrealizedPnl
 *
 * Run via `pnpm --filter=@tim/web test` (node:test + tsx).
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { derivePaperAccount } from '../src/lib/paper.ts';

const approx = (a, b, eps = 0.01) =>
  assert.ok(Math.abs(a - b) <= eps, `expected ${a} ≈ ${b} (±${eps})`);
const invariant = (s) => approx(s.equity - s.startingEquity, s.realizedPnl + s.unrealizedPnl);

test('a live mark overrides the last-fill price for unrealized PnL + equity', () => {
  const fills = [{ symbol: 'AAPL', side: 'buy', qty: 100, price: 200, realizedPnlUsd: 0 }];

  const base = derivePaperAccount(100000, fills); // marked at last fill (200)
  approx(base.unrealizedPnl, 0);
  approx(base.equity, 100000);

  const marked = derivePaperAccount(100000, fills, { AAPL: 220 });
  approx(marked.cash, 80000); // cash unaffected by the mark
  approx(marked.positions[0].lastPrice, 220);
  approx(marked.positions[0].marketValue, 22000);
  approx(marked.unrealizedPnl, 2000); // 100 * (220 - 200)
  approx(marked.equity, 102000); // 80000 cash + 22000 market value
  invariant(marked);
});

test('a down mark produces negative unrealized PnL', () => {
  const fills = [{ symbol: 'MSFT', side: 'buy', qty: 10, price: 400, realizedPnlUsd: 0 }];
  const s = derivePaperAccount(100000, fills, { MSFT: 380 });
  approx(s.unrealizedPnl, -200);
  approx(s.equity, 99800);
  invariant(s);
});

test('unmarked symbols fall back to their last fill price', () => {
  const fills = [
    { symbol: 'AAPL', side: 'buy', qty: 10, price: 200, realizedPnlUsd: 0 },
    { symbol: 'MSFT', side: 'buy', qty: 10, price: 400, realizedPnlUsd: 0 },
  ];
  const s = derivePaperAccount(100000, fills, { AAPL: 210 }); // only AAPL marked live
  const aapl = s.positions.find((p) => p.symbol === 'AAPL');
  const msft = s.positions.find((p) => p.symbol === 'MSFT');
  approx(aapl.lastPrice, 210);
  approx(msft.lastPrice, 400);
  approx(aapl.unrealizedPnl, 100); // 10 * (210 - 200)
  approx(msft.unrealizedPnl, 0);
  invariant(s);
});

test('marks never affect realized PnL or cash', () => {
  const fills = [
    { symbol: 'AAPL', side: 'buy', qty: 100, price: 200, realizedPnlUsd: 0 },
    { symbol: 'AAPL', side: 'sell', qty: 40, price: 210, realizedPnlUsd: 400 },
  ];
  const s = derivePaperAccount(100000, fills, { AAPL: 230 });
  approx(s.cash, 88400); // 100000 - 100*200 + 40*210
  approx(s.realizedPnl, 400);
  approx(s.unrealizedPnl, 1800); // held 60 @ 200, marked 230 -> 60 * 30
  approx(s.equity, 102200); // 88400 cash + 60*230 market value
  invariant(s);
});
