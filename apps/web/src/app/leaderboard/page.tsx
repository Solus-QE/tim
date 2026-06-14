import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { CornerTicks } from '@/components/ui/corner-ticks';
import { loadVerifiedTraderCards, sortTraders, type SortKey } from '@/lib/traders';
import type { TraderCardData } from '@/components/trader-card';
import { fmtPct, fmtPctUnsigned, fmtRatio } from '@/lib/utils';

export const metadata: Metadata = {
  title: 'Leaderboard: top algorithmic traders',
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
      <main id="main" className="flex-1">
        <header className="border-b border-line">
          <div className="container-wide pt-16 pb-12 md:pt-20 md:pb-14">
            <p className="kicker rise mb-4" style={{ animationDelay: '40ms' }}>
              Leaderboard
            </p>
            <h1
              className="display rise text-4xl leading-[1.05] text-ink md:text-5xl"
              style={{ animationDelay: '120ms' }}
            >
              {currentTab.label}
            </h1>
            <p className="rise mt-5 max-w-2xl text-lg text-ink-muted" style={{ animationDelay: '220ms' }}>
              {currentTab.subtitle}.
            </p>
            <div aria-hidden className="ruler rise mt-10" style={{ animationDelay: '320ms' }} />
          </div>
        </header>
        <section>
          <div className="container-wide py-10">
            <div className="mb-8 flex flex-wrap items-center gap-2">
              {TABS.map((t) => (
                <Link
                  key={t.key}
                  href={`/leaderboard?rank=${t.key}` as const}
                  className={
                    'rounded-full border px-4 py-1.5 text-sm font-medium transition-colors ' +
                    (t.key === rank
                      ? 'border-ink bg-ink text-canvas'
                      : 'border-line-strong text-ink-muted hover:bg-ink/[0.06] hover:text-ink')
                  }
                  prefetch={false}
                >
                  {t.label}
                </Link>
              ))}
            </div>
            <div className="group relative">
              <CornerTicks />
              <div className="overflow-hidden rounded-xl border border-line bg-canvas-card shadow-soft">
              <table className="w-full text-sm">
                <thead>
                  <tr className="label border-b border-line bg-canvas-alt text-ink-subtle">
                    <th className="w-12 px-5 py-3.5 text-left font-semibold">#</th>
                    <th className="px-5 py-3.5 text-left font-semibold">Trader</th>
                    <th className="px-5 py-3.5 text-right font-semibold">Total return</th>
                    <th className="px-5 py-3.5 text-right font-semibold">Sharpe</th>
                    <th className="px-5 py-3.5 text-right font-semibold">Max drawdown</th>
                    <th className="px-5 py-3.5 text-right font-semibold">Trades</th>
                  </tr>
                </thead>
                <tbody>
                  {sorted.map((t, idx) => (
                    <Row key={t.publicSlug} rank={idx + 1} trader={t} />
                  ))}
                </tbody>
              </table>
              </div>
            </div>
            {sorted.length === 0 && (
              <p className="mt-6 text-center text-ink-muted">No verified traders yet.</p>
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
    <tr className="border-t border-line transition-colors hover:bg-ink/[0.03]">
      <td className="nums px-5 py-4">
        <span className={rank <= 3 ? 'font-bold text-ink' : 'text-ink-subtle'}>
          {rank}
        </span>
      </td>
      <td className="px-5 py-4">
        <Link
          href={`/t/${trader.publicSlug}`}
          className="display text-base text-ink underline-offset-4 hover:underline"
        >
          {trader.displayName}
          {trader.isDemoSeed && <span className="label ml-2 align-middle text-warn">Demo</span>}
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
      <td className="px-5 py-4 text-right nums text-danger">
        {fmtPctUnsigned(trader.metrics.maxDrawdown, 1)}
      </td>
      <td className="px-5 py-4 text-right nums text-ink-subtle">
        {trader.metrics.tradeCount.toLocaleString()}
      </td>
    </tr>
  );
}
