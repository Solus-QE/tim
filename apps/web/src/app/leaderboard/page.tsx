import type { Metadata } from 'next';
import Link from 'next/link';
import { ShieldCheck } from 'lucide-react';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { loadVerifiedTraderCards, sortTraders, type SortKey } from '@/lib/traders';
import type { TraderCardData } from '@/components/trader-card';
import { fmtPct, fmtPctUnsigned, fmtRatio } from '@/lib/utils';

export const metadata: Metadata = {
  title: 'Leaderboard — Top algorithmic traders',
  description:
    'Top verified algorithmic traders on tim ranked by total return, risk-adjusted return, and drawdown discipline.',
};

const TABS: { key: SortKey; label: string; subtitle: string }[] = [
  { key: 'return', label: 'Top return', subtitle: 'Highest 12-month total return' },
  { key: 'sharpe', label: 'Top Sharpe', subtitle: 'Best risk-adjusted return' },
  { key: 'drawdown', label: 'Best discipline', subtitle: 'Lowest peak-to-trough drawdown' },
];

type SearchParams = Promise<{ rank?: string }>;

function asRank(v: string | undefined): SortKey {
  if (v === 'sharpe' || v === 'drawdown' || v === 'return') return v;
  return 'return';
}

export default async function LeaderboardPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const rank = asRank(params.rank);
  const traders = await loadVerifiedTraderCards();
  const sorted = sortTraders(traders, rank);

  const currentTab = TABS.find((t) => t.key === rank) ?? TABS[0]!;

  return (
    <>
      <SiteHeader />
      <main className="flex-1">
        <header className="border-b border-ink/10">
          <div className="container-wide py-10">
            <p className="text-xs uppercase tracking-widest text-accent font-semibold">
              Leaderboard
            </p>
            <h1 className="text-3xl md:text-4xl font-semibold tracking-tight mt-2">
              {currentTab.label}
            </h1>
            <p className="mt-2 text-ink-muted max-w-2xl">{currentTab.subtitle}</p>
          </div>
        </header>
        <section>
          <div className="container-wide py-8">
            <div className="mb-6 flex items-center gap-2 flex-wrap">
              {TABS.map((t) => (
                <Link
                  key={t.key}
                  href={`/leaderboard?rank=${t.key}` as const}
                  className={
                    'px-4 py-2 rounded-md text-sm border transition-colors ' +
                    (t.key === rank
                      ? 'bg-accent text-accent-fg border-accent'
                      : 'border-ink/15 text-ink-muted hover:bg-canvas-alt')
                  }
                  prefetch={false}
                >
                  {t.label}
                </Link>
              ))}
            </div>
            <div className="overflow-hidden rounded-lg border border-ink/10">
              <table className="w-full text-sm">
                <thead className="bg-canvas-alt">
                  <tr className="text-xs uppercase tracking-wider text-ink-subtle">
                    <th className="text-left p-3 w-12">#</th>
                    <th className="text-left p-3">Trader</th>
                    <th className="text-right p-3">Total return</th>
                    <th className="text-right p-3">Sharpe</th>
                    <th className="text-right p-3">Max drawdown</th>
                    <th className="text-right p-3">Trades</th>
                  </tr>
                </thead>
                <tbody>
                  {sorted.map((t, idx) => (
                    <Row key={t.publicSlug} rank={idx + 1} trader={t} />
                  ))}
                </tbody>
              </table>
            </div>
            {sorted.length === 0 && (
              <p className="text-ink-muted mt-6 text-center">No verified traders yet.</p>
            )}
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}

function Row({ rank, trader }: { rank: number; trader: TraderCardData }) {
  return (
    <tr className="border-t border-ink/5 hover:bg-canvas-alt/50 transition-colors">
      <td className="p-3 nums text-ink-subtle">{rank}</td>
      <td className="p-3">
        <Link href={`/t/${trader.publicSlug}`} className="hover:underline">
          <span className="font-medium">{trader.displayName}</span>
        </Link>
        <div className="flex items-center gap-2 text-xs text-ink-subtle mt-0.5">
          <span className="inline-flex items-center gap-1 text-success">
            <ShieldCheck className="h-3 w-3" /> verified
          </span>
          {trader.isDemoSeed && <span className="text-accent uppercase tracking-wider">demo</span>}
        </div>
      </td>
      <td
        className={
          'p-3 text-right nums font-semibold ' +
          ((trader.metrics.totalReturn ?? 0) >= 0 ? 'text-success' : 'text-danger')
        }
      >
        {fmtPct(trader.metrics.totalReturn)}
      </td>
      <td className="p-3 text-right nums">{fmtRatio(trader.metrics.sharpe)}</td>
      <td className="p-3 text-right nums text-danger">
        {fmtPctUnsigned(trader.metrics.maxDrawdown, 1)}
      </td>
      <td className="p-3 text-right nums text-ink-subtle">
        {trader.metrics.tradeCount.toLocaleString()}
      </td>
    </tr>
  );
}
