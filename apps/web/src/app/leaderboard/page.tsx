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
        <header className="border-b border-line">
          <div className="container-wide pt-14 pb-12 md:pt-16 md:pb-14">
            <span className="label">Leaderboard</span>
            <h1 className="display mt-3 text-4xl md:text-5xl leading-[1.04] text-ink">
              {currentTab.label}.
            </h1>
            <p className="mt-5 text-ink-muted max-w-2xl">{currentTab.subtitle}.</p>
          </div>
        </header>
        <section>
          <div className="container-wide py-10">
            <div className="mb-8 flex items-center gap-1 border-b border-line">
              {TABS.map((t) => (
                <Link
                  key={t.key}
                  href={`/leaderboard?rank=${t.key}` as const}
                  className={
                    'px-4 py-3 text-sm transition-colors border-b -mb-px ' +
                    (t.key === rank
                      ? 'border-ink text-ink font-medium'
                      : 'border-transparent text-ink-muted hover:text-ink')
                  }
                  prefetch={false}
                >
                  {t.label}
                </Link>
              ))}
            </div>
            <div className="overflow-hidden border border-line">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-[10px] uppercase tracking-[0.16em] text-ink-subtle font-medium border-b border-line">
                    <th className="text-left px-5 py-3 w-12">#</th>
                    <th className="text-left px-5 py-3">Trader</th>
                    <th className="text-right px-5 py-3">Total return</th>
                    <th className="text-right px-5 py-3">Sharpe</th>
                    <th className="text-right px-5 py-3">Max drawdown</th>
                    <th className="text-right px-5 py-3">Trades</th>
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
    <tr className="border-t border-line hover:bg-ink/[0.03] transition-colors">
      <td className="px-5 py-4 nums text-ink-subtle">{rank}</td>
      <td className="px-5 py-4">
        <Link
          href={`/t/${trader.publicSlug}`}
          className="font-medium text-ink hover:text-accent transition-colors"
        >
          {trader.displayName}
        </Link>
        <div className="flex items-center gap-2 text-[10px] text-ink-subtle mt-1.5 uppercase tracking-[0.12em]">
          <span className="inline-flex items-center gap-1 text-success/80 font-medium">
            <ShieldCheck className="h-3 w-3" /> verified
          </span>
          {trader.isDemoSeed && (
            <span className="text-warn/80 font-medium">demo</span>
          )}
        </div>
      </td>
      <td
        className={
          'px-5 py-4 text-right nums font-medium ' +
          ((trader.metrics.totalReturn ?? 0) >= 0 ? 'text-success' : 'text-danger')
        }
      >
        {fmtPct(trader.metrics.totalReturn)}
      </td>
      <td className="px-5 py-4 text-right nums text-ink">{fmtRatio(trader.metrics.sharpe)}</td>
      <td className="px-5 py-4 text-right nums text-danger/80">
        {fmtPctUnsigned(trader.metrics.maxDrawdown, 1)}
      </td>
      <td className="px-5 py-4 text-right nums text-ink-subtle">
        {trader.metrics.tradeCount.toLocaleString()}
      </td>
    </tr>
  );
}
