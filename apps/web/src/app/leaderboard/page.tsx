import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { loadVerifiedTraderCards, sortTraders, type SortKey } from '@/lib/traders';
import type { TraderCardData } from '@/components/trader-card';
import { fmtPct, fmtPctUnsigned, fmtRatio } from '@/lib/utils';

export const metadata: Metadata = {
  title: 'Leaderboard — Top algorithmic traders',
  description:
    'Top verified algorithmic traders on Sisul ranked by total return, risk-adjusted return, and drawdown discipline.',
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
          <div className="container-wide pt-16 pb-12 md:pt-20 md:pb-14">
            <p className="kicker mb-5">leaderboard // ranked book</p>
            <h1 className="display text-3xl md:text-[2.5rem] leading-[1.1] text-ink">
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
                    'px-4 py-3 font-mono text-[13px] transition-colors border-b -mb-px ' +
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
                  <tr className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-subtle font-medium border-b border-line">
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
          className="text-ink hover:text-ink-muted transition-colors"
        >
          {trader.displayName}
          {trader.isDemoSeed && (
            <span className="ml-2 text-xs italic text-ink-subtle font-normal">
              demo
            </span>
          )}
        </Link>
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
