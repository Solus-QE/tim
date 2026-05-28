/**
 * Metrics we compute on the fly from a trader's verified trade list.
 *
 * Kept separate from persisted PerformanceSnapshot fields (Sharpe, Sortino,
 * etc.) because these are cheap to recompute and we want them to update
 * the moment the chain extends — no batch job to wait for.
 *
 * Pure functions; safe to call during SSR.
 */

type Side = 'buy' | 'sell';

type TradeLike = {
  side: Side;
  qty: string | number;
  price: string | number;
  executed_at: string;
  instrument: string;
};

export type DerivedMetrics = {
  /** Calmar ratio = annualized return / max drawdown. Higher is better;
   *  >1 is "this strategy made back its worst-ever drawdown in under a year." */
  calmar: number | null;
  /** Average holding period across closed positions, in calendar days. */
  avgHoldingDays: number | null;
  /** Number of distinct round-trip closes (FIFO). */
  closedTrades: number;
  /** Median holding period in days. Less skewed by long-tail outliers. */
  medianHoldingDays: number | null;
  /** Calendar days spanned by the trade history. Useful for "12mo return"
   *  context — if the history is 4 months, the "12-mo" label is misleading. */
  historyDays: number;
};

/** Compute Calmar + holding-period stats from a verified trade list. */
export function deriveMetrics(
  trades: TradeLike[],
  totalReturn: number | null,
  maxDrawdown: number | null,
): DerivedMetrics {
  if (trades.length === 0) {
    return {
      calmar: null,
      avgHoldingDays: null,
      medianHoldingDays: null,
      closedTrades: 0,
      historyDays: 0,
    };
  }

  // FIFO match buys to sells to compute holding periods.
  const openLots: Map<string, Array<{ qty: number; at: number }>> = new Map();
  const holdingsDays: number[] = [];
  for (const t of trades) {
    const qty = Number(t.qty);
    const at = new Date(t.executed_at).getTime();
    const lots = openLots.get(t.instrument) ?? [];
    if (t.side === 'buy') {
      lots.push({ qty, at });
      openLots.set(t.instrument, lots);
      continue;
    }
    // sell — close against oldest open lots.
    let remaining = qty;
    while (remaining > 0 && lots.length > 0) {
      const lot = lots[0]!;
      const close = Math.min(remaining, lot.qty);
      const days = (at - lot.at) / 86_400_000;
      if (days >= 0) holdingsDays.push(days);
      remaining -= close;
      if (close === lot.qty) lots.shift();
      else lot.qty -= close;
    }
    if (lots.length === 0) openLots.delete(t.instrument);
    else openLots.set(t.instrument, lots);
  }

  const firstAt = new Date(trades[0]!.executed_at).getTime();
  const lastAt = new Date(trades[trades.length - 1]!.executed_at).getTime();
  const historyDays = Math.max(1, Math.round((lastAt - firstAt) / 86_400_000));

  let calmar: number | null = null;
  if (totalReturn !== null && maxDrawdown !== null && maxDrawdown > 0) {
    // Annualize the period return: (1 + r)^(365/days) - 1. For short histories
    // we floor at 1 day to avoid divide-by-zero, and we cap the annualization
    // exponent at 5 so a one-week +1% return doesn't extrapolate to absurdity.
    const exponent = Math.min(5, 365 / Math.max(historyDays, 1));
    const annualized = Math.pow(1 + totalReturn, exponent) - 1;
    calmar = annualized / maxDrawdown;
  }

  const sortedHolds = [...holdingsDays].sort((a, b) => a - b);
  const median = sortedHolds.length
    ? sortedHolds.length % 2 === 1
      ? sortedHolds[(sortedHolds.length - 1) / 2]!
      : (sortedHolds[sortedHolds.length / 2 - 1]! + sortedHolds[sortedHolds.length / 2]!) / 2
    : null;

  return {
    calmar,
    avgHoldingDays: holdingsDays.length
      ? holdingsDays.reduce((s, d) => s + d, 0) / holdingsDays.length
      : null,
    medianHoldingDays: median,
    closedTrades: holdingsDays.length,
    historyDays,
  };
}

/** Format a holding period in days as a human-friendly span. */
export function fmtHoldingPeriod(days: number | null | undefined): string {
  if (days === null || days === undefined || !Number.isFinite(days)) return '—';
  if (days < 1) {
    const hours = Math.max(1, Math.round(days * 24));
    return `${hours}h`;
  }
  if (days < 30) return `${days.toFixed(1)}d`;
  if (days < 365) return `${(days / 30).toFixed(1)}mo`;
  return `${(days / 365).toFixed(1)}y`;
}
