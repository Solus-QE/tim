/**
 * Pure derivation of a paper account's positions / cash / equity from its fill
 * ledger. PAPER SIMULATION, display only. The authoritative ledger (Decimal)
 * lives in the DB and is computed by the engine; this derives a view for the
 * dashboards. Realized PnL is read from the stored per-fill value; positions
 * and unrealized PnL are derived FIFO and marked at a live market-data quote when
 * one is supplied (real-time unrealized PnL), else at each symbol's last fill
 * price (the only "current price" a self-contained sim has).
 *
 * Numbers (not Decimal) are fine here: nothing derived is persisted or hashed.
 */

export type LedgerFill = {
  symbol: string;
  side: 'buy' | 'sell';
  qty: number;
  price: number;
  realizedPnlUsd: number;
};

export type PaperPosition = {
  symbol: string;
  qty: number;
  avgPrice: number;
  lastPrice: number;
  marketValue: number;
  unrealizedPnl: number;
};

export type PaperSnapshot = {
  startingEquity: number;
  cash: number;
  realizedPnl: number;
  marketValue: number;
  unrealizedPnl: number;
  equity: number;
  totalReturn: number;
  fillCount: number;
  positions: PaperPosition[];
};

const EPS = 1e-9;

/**
 * Derive an account snapshot from its fills (chronological order). When
 * `markPrices` is supplied (symbol -> live price), open positions are marked at
 * the live price for real-time unrealized PnL; otherwise they fall back to the
 * last fill price.
 */
export function derivePaperAccount(
  startingEquity: number,
  fills: LedgerFill[],
  markPrices?: Record<string, number>,
): PaperSnapshot {
  const lots: Record<string, Array<{ qty: number; price: number }>> = {};
  const lastPrice: Record<string, number> = {};
  let cash = startingEquity;
  let realized = 0;

  for (const f of fills) {
    lastPrice[f.symbol] = f.price;
    realized += f.realizedPnlUsd;
    if (f.side === 'buy') {
      cash -= f.qty * f.price;
      (lots[f.symbol] ??= []).push({ qty: f.qty, price: f.price });
    } else {
      cash += f.qty * f.price;
      let remaining = f.qty;
      const arr = lots[f.symbol] ?? [];
      while (remaining > EPS && arr.length > 0) {
        const lot = arr[0]!;
        const close = Math.min(remaining, lot.qty);
        lot.qty -= close;
        remaining -= close;
        if (lot.qty <= EPS) arr.shift();
      }
    }
  }

  const positions: PaperPosition[] = [];
  let marketValue = 0;
  let unrealizedPnl = 0;
  for (const [symbol, arr] of Object.entries(lots)) {
    const qty = arr.reduce((s, l) => s + l.qty, 0);
    if (qty <= EPS) continue;
    const cost = arr.reduce((s, l) => s + l.qty * l.price, 0);
    const avgPrice = cost / qty;
    const lp = markPrices?.[symbol] ?? lastPrice[symbol] ?? avgPrice;
    const mv = qty * lp;
    const u = qty * (lp - avgPrice);
    marketValue += mv;
    unrealizedPnl += u;
    positions.push({ symbol, qty, avgPrice, lastPrice: lp, marketValue: mv, unrealizedPnl: u });
  }
  positions.sort((a, b) => b.marketValue - a.marketValue);

  const equity = cash + marketValue;
  const totalReturn = startingEquity > 0 ? (equity - startingEquity) / startingEquity : 0;

  return {
    startingEquity,
    cash,
    realizedPnl: realized,
    marketValue,
    unrealizedPnl,
    equity,
    totalReturn,
    fillCount: fills.length,
    positions,
  };
}

export type TimedFill = LedgerFill & { filledAt: string };

export type PaperEquityPoint = {
  at: string;
  equity: number;
  realizedPnl: number;
};

/**
 * Replay the ledger fill-by-fill and snapshot account equity after each fill,
 * the time series behind the equity chart. Open positions are marked at the
 * last fill price seen for each symbol (the only "current price" a self-contained
 * paper sim has), so equity steps at fill times and is flat between them.
 * Display only; never persisted. Fills must be in chronological order.
 */
export function derivePaperEquityCurve(
  startingEquity: number,
  fills: TimedFill[],
): PaperEquityPoint[] {
  const lots: Record<string, Array<{ qty: number; price: number }>> = {};
  const lastPrice: Record<string, number> = {};
  let cash = startingEquity;
  let realized = 0;
  const points: PaperEquityPoint[] = [];

  for (const f of fills) {
    lastPrice[f.symbol] = f.price;
    realized += f.realizedPnlUsd;
    if (f.side === 'buy') {
      cash -= f.qty * f.price;
      (lots[f.symbol] ??= []).push({ qty: f.qty, price: f.price });
    } else {
      cash += f.qty * f.price;
      let remaining = f.qty;
      const arr = lots[f.symbol] ?? [];
      while (remaining > EPS && arr.length > 0) {
        const lot = arr[0]!;
        const close = Math.min(remaining, lot.qty);
        lot.qty -= close;
        remaining -= close;
        if (lot.qty <= EPS) arr.shift();
      }
    }

    let marketValue = 0;
    for (const [symbol, arr] of Object.entries(lots)) {
      const qty = arr.reduce((s, l) => s + l.qty, 0);
      if (qty <= EPS) continue;
      marketValue += qty * (lastPrice[symbol] ?? 0);
    }
    points.push({ at: f.filledAt, equity: cash + marketValue, realizedPnl: realized });
  }

  return points;
}
