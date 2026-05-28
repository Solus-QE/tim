/**
 * Aggregate the trader's verified trades by instrument and render a
 * horizontal bar showing share of trade volume (count-weighted; we don't
 * have notional dollar exposure on the chain rows in a verifier-friendly
 * way, so count is the honest metric).
 *
 * Computed at render time from the engine's already-fetched trade list;
 * no extra DB or HTTP call.
 */

type TradeLike = {
  instrument: string;
};

type Bucket = {
  instrument: string;
  count: number;
  share: number;
};

const TOP_N = 8;

export function buildInstrumentBreakdown(trades: TradeLike[]): Bucket[] {
  if (trades.length === 0) return [];
  const counts = new Map<string, number>();
  for (const t of trades) {
    counts.set(t.instrument, (counts.get(t.instrument) ?? 0) + 1);
  }
  const total = trades.length;
  const buckets = [...counts.entries()]
    .map(([instrument, count]) => ({
      instrument,
      count,
      share: count / total,
    }))
    .sort((a, b) => b.count - a.count);

  if (buckets.length <= TOP_N) return buckets;

  const top = buckets.slice(0, TOP_N);
  const otherCount = buckets.slice(TOP_N).reduce((s, b) => s + b.count, 0);
  top.push({ instrument: 'Other', count: otherCount, share: otherCount / total });
  return top;
}

export function InstrumentBreakdown({ trades }: { trades: TradeLike[] }) {
  const buckets = buildInstrumentBreakdown(trades);
  if (buckets.length === 0) return null;

  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 mb-2">
        <h3 className="text-sm font-medium tracking-tight text-ink">
          What they trade
        </h3>
        <p className="text-xs text-ink-subtle">
          By fill count · {buckets.length} unique
          {buckets.length === 1 ? ' instrument' : ' instruments'}
        </p>
      </div>
      <ul className="divide-y divide-line border-y border-line">
        {buckets.map((b) => (
          <li
            key={b.instrument}
            className="grid grid-cols-[6rem_1fr_3.5rem] items-center gap-3 py-2.5"
          >
            <span className="font-mono text-sm text-ink truncate">
              {b.instrument}
            </span>
            <div
              className="h-1 bg-line rounded-sm overflow-hidden"
              role="img"
              aria-label={`${(b.share * 100).toFixed(1)}% of trades`}
            >
              <div
                className="h-full bg-ink/60"
                style={{ width: `${Math.max(2, b.share * 100)}%` }}
              />
            </div>
            <span className="nums text-xs text-ink-subtle text-right">
              {(b.share * 100).toFixed(1)}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
