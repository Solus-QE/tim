/**
 * Presentational pieces shared by the paper-desk panel (the hub) and the
 * investor paper-mirror detail page. Server-safe (no client hooks). All numbers
 * are display-only views derived from the PaperFill ledger (see lib/paper.ts);
 * the authoritative Decimal ledger lives in the DB. PAPER SIMULATION.
 */
import type { PaperSnapshot } from '@/lib/paper';
import { fmtPct, fmtUsd } from '@/lib/utils';

export type PaperFillDisplay = {
  id: string;
  symbol: string;
  side: 'buy' | 'sell';
  qty: number;
  price: number;
  realizedPnlUsd: number;
  filledAt: string;
};

function Stat({
  label,
  value,
  tone,
  large,
}: {
  label: string;
  value: string;
  tone?: 'pos' | 'neg' | 'neutral';
  large?: boolean;
}) {
  const cls = tone === 'pos' ? 'text-success' : tone === 'neg' ? 'text-danger' : 'text-ink';
  return (
    <div className="rounded-none border border-ink/10 bg-canvas p-4">
      <p className="text-xs uppercase tracking-wider text-ink-subtle">{label}</p>
      <p className={`mt-1 ${large ? 'text-2xl' : 'text-lg'} font-semibold nums ${cls}`}>{value}</p>
    </div>
  );
}

const tone = (n: number): 'pos' | 'neg' | 'neutral' =>
  n > 0 ? 'pos' : n < 0 ? 'neg' : 'neutral';

export function PaperSnapshotStats({ snapshot }: { snapshot: PaperSnapshot }) {
  return (
    <div className="grid gap-4 grid-cols-2 md:grid-cols-3 lg:grid-cols-6">
      <Stat label="Equity" value={fmtUsd(snapshot.equity, 2)} large />
      <Stat label="Total return" value={fmtPct(snapshot.totalReturn)} tone={tone(snapshot.totalReturn)} large />
      <Stat label="Cash" value={fmtUsd(snapshot.cash, 2)} />
      <Stat label="Realized PnL" value={fmtUsd(snapshot.realizedPnl, 2)} tone={tone(snapshot.realizedPnl)} />
      <Stat label="Unrealized PnL" value={fmtUsd(snapshot.unrealizedPnl, 2)} tone={tone(snapshot.unrealizedPnl)} />
      <Stat label="Open positions" value={snapshot.positions.length.toLocaleString()} />
    </div>
  );
}

export function PaperPositionsTable({ snapshot }: { snapshot: PaperSnapshot }) {
  if (snapshot.positions.length === 0) {
    return <p className="text-sm text-ink-muted">No open positions.</p>;
  }
  return (
    <div className="overflow-hidden rounded-none border border-ink/10">
      <table className="w-full text-sm">
        <thead className="bg-canvas-alt text-xs uppercase tracking-wider text-ink-subtle">
          <tr>
            <th className="text-left p-3">Symbol</th>
            <th className="text-right p-3">Qty</th>
            <th className="text-right p-3">Avg cost</th>
            <th className="text-right p-3">Last</th>
            <th className="text-right p-3">Market value</th>
            <th className="text-right p-3">Unrealized</th>
          </tr>
        </thead>
        <tbody className="nums">
          {snapshot.positions.map((p) => (
            <tr key={p.symbol} className="border-t border-ink/5">
              <td className="p-3 font-medium">{p.symbol}</td>
              <td className="p-3 text-right">
                {p.qty.toLocaleString(undefined, { maximumFractionDigits: 4 })}
              </td>
              <td className="p-3 text-right">{fmtUsd(p.avgPrice, 2)}</td>
              <td className="p-3 text-right">{fmtUsd(p.lastPrice, 2)}</td>
              <td className="p-3 text-right">{fmtUsd(p.marketValue, 2)}</td>
              <td
                className={
                  'p-3 text-right ' +
                  (p.unrealizedPnl > 0
                    ? 'text-success'
                    : p.unrealizedPnl < 0
                      ? 'text-danger'
                      : 'text-ink-subtle')
                }
              >
                {fmtUsd(p.unrealizedPnl, 2)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function PaperFillsTable({
  fills,
  limit = 50,
}: {
  fills: PaperFillDisplay[];
  limit?: number;
}) {
  if (fills.length === 0) {
    return <p className="text-sm text-ink-muted">No fills yet.</p>;
  }
  const shown = fills.slice(0, limit);
  return (
    <>
      <div className="overflow-hidden rounded-none border border-ink/10">
        <table className="w-full text-sm">
          <thead className="bg-canvas-alt text-xs uppercase tracking-wider text-ink-subtle">
            <tr>
              <th className="text-left p-3">Filled</th>
              <th className="text-left p-3">Symbol</th>
              <th className="text-left p-3">Side</th>
              <th className="text-right p-3">Qty</th>
              <th className="text-right p-3">Price</th>
              <th className="text-right p-3">Realized PnL</th>
            </tr>
          </thead>
          <tbody className="nums">
            {shown.map((f) => (
              <tr key={f.id} className="border-t border-ink/5">
                <td className="p-3 text-xs text-ink-subtle">
                  {new Date(f.filledAt).toISOString().slice(0, 16).replace('T', ' ')}
                </td>
                <td className="p-3 font-medium">{f.symbol}</td>
                <td className={'p-3 text-xs ' + (f.side === 'buy' ? 'text-success' : 'text-danger')}>
                  {f.side.toUpperCase()}
                </td>
                <td className="p-3 text-right">
                  {f.qty.toLocaleString(undefined, { maximumFractionDigits: 4 })}
                </td>
                <td className="p-3 text-right">{fmtUsd(f.price, 2)}</td>
                <td
                  className={
                    'p-3 text-right ' +
                    (f.realizedPnlUsd > 0
                      ? 'text-success'
                      : f.realizedPnlUsd < 0
                        ? 'text-danger'
                        : 'text-ink-subtle')
                  }
                >
                  {f.realizedPnlUsd === 0 ? '—' : fmtUsd(f.realizedPnlUsd, 2)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {fills.length > limit && (
        <p className="text-xs text-ink-subtle mt-2">
          Showing most recent {limit} of {fills.length.toLocaleString()} fills.
        </p>
      )}
    </>
  );
}
