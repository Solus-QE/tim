import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireSession } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { getMirrorReplay } from '@/lib/engine';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { MirrorEquityChart, type MirrorEquityPoint } from '@/components/mirror-equity-chart';
import { fmtPct, fmtUsd } from '@/lib/utils';

export const metadata: Metadata = {
  title: 'Mirror detail',
  robots: { index: false },
};

type Params = { traderSlug: string };

export default async function MirrorDetailPage({ params }: { params: Promise<Params> }) {
  const { traderSlug } = await params;
  const { user } = await requireSession();

  const investor = await prisma.investorProfile.findUnique({ where: { userId: user.id } });
  if (!investor) {
    return (
      <>
        <SiteHeader />
        <main id="main" className="flex-1">
          <div className="container-narrow py-16">
            <h1 className="text-3xl font-semibold tracking-tight">Set up your investor profile</h1>
            <p className="mt-3 text-ink-muted">
              You need an investor profile before opening mirror dashboards.
            </p>
            <div className="mt-6">
              <Button asChild>
                <Link href="/dashboard/investor/onboarding">Set it up</Link>
              </Button>
            </div>
          </div>
        </main>
        <SiteFooter />
      </>
    );
  }

  const trader = await prisma.traderProfile.findUnique({
    where: { publicSlug: traderSlug },
  });
  if (!trader) notFound();

  const intent = await prisma.allocationIntent.findUnique({
    where: { investorId_traderId: { investorId: investor.id, traderId: trader.id } },
  });
  if (!intent || intent.status !== 'active') {
    return (
      <>
        <SiteHeader />
        <main id="main" className="flex-1">
          <div className="container-narrow py-16">
            <h1 className="text-3xl font-semibold tracking-tight">
              You don&apos;t have an active mirror for {trader.displayName}
            </h1>
            <p className="mt-3 text-ink-muted">
              Express interest with an amount on the trader&apos;s profile, then click Subscribe.
            </p>
            <div className="mt-6">
              <Button asChild>
                <Link href={`/t/${traderSlug}`}>Open trader profile</Link>
              </Button>
            </div>
          </div>
        </main>
        <SiteFooter />
      </>
    );
  }

  const allocation = Number(intent.amountUsd);

  let replay;
  let engineError: string | null = null;
  try {
    replay = await getMirrorReplay(traderSlug, allocation);
  } catch (err) {
    engineError = err instanceof Error ? err.message : 'engine unavailable';
  }

  const equityPoints: MirrorEquityPoint[] = replay
    ? replay.curve.map((p) => ({
        at: p.at,
        trader_equity: Number(p.trader_equity),
        investor_equity: Number(p.investor_equity),
        investor_equity_net: Number(p.investor_equity_net),
      }))
    : [];

  const investorReturn = replay ? Number(replay.total_return) : 0;
  const endingEquity = replay ? Number(replay.ending_investor_equity) : allocation;
  const mirrorRatio = replay ? Number(replay.mirror_ratio) : 0;
  // High-watermark performance fee (simulated, display-only).
  const feeShare = replay ? Number(replay.performance_fee_share) : 0;
  const totalFee = replay ? Number(replay.total_performance_fee) : 0;
  const netEndingEquity = replay ? Number(replay.net_ending_equity) : allocation;
  const netReturn = replay ? Number(replay.net_total_return) : 0;
  const effectiveFeeRate = replay ? Number(replay.effective_fee_rate) : 0;

  return (
    <>
      <SiteHeader />
      <main id="main" className="flex-1">
        <header className="border-b border-line">
          <div className="container-wide py-8">
            <p className="text-xs uppercase tracking-widest text-accent-muted font-semibold">
              Mirror dashboard · Simulation
            </p>
            <h1 className="text-2xl md:text-3xl font-semibold tracking-tight mt-1">
              {trader.displayName}
            </h1>
            <p className="mt-1 text-sm text-ink-subtle">
              Projecting what a {fmtUsd(allocation)} allocation would have done if it had
              mirrored this trader&apos;s verified history. No money moves pre-license.
            </p>
            <div className="mt-3 flex items-center flex-wrap gap-4 text-sm text-ink-muted">
              <span>
                Allocation:{' '}
                <strong className="text-ink nums">{fmtUsd(allocation)}</strong>
              </span>
              <span>
                Mirror ratio:{' '}
                <strong className="text-ink nums">{(mirrorRatio * 100).toFixed(2)}%</strong>
              </span>
              <span>
                Trader fee (at launch):{' '}
                <strong className="text-ink nums">
                  {(Number(trader.performanceFeeShare) * 100).toFixed(0)}% of profits
                </strong>
              </span>
              <Link href={`/t/${traderSlug}`} className="text-accent-muted hover:underline">
                Trader profile →
              </Link>
            </div>
          </div>
        </header>

        {engineError && (
          <section className="border-b border-line">
            <div className="container-wide py-4">
              <div className="rounded-xl border border-danger/30 bg-danger/5 p-3 text-sm text-danger">
                Could not load mirror data: {engineError}
              </div>
            </div>
          </section>
        )}

        {replay && (
          <>
            <section>
              <div className="container-wide py-8 grid gap-6 md:grid-cols-4">
                <Stat label="Gross return" value={fmtPct(investorReturn)} positive={investorReturn >= 0} large />
                <Stat label="Net return (after fee)" value={fmtPct(netReturn)} positive={netReturn >= 0} large />
                <Stat label="Performance fee" value={fmtUsd(totalFee)} large />
                <Stat label="Trades mirrored" value={replay.trades.length.toLocaleString()} large />
              </div>
            </section>

            <section className="border-t border-line">
              <div className="container-wide py-8">
                <h2 className="display text-2xl font-bold tracking-tight text-ink">After the performance fee</h2>
                <p className="text-sm text-ink-muted mt-1 mb-4 max-w-2xl">
                  Simulated high-watermark performance fee at the trader&apos;s{' '}
                  {(feeShare * 100).toFixed(0)}% rate. The fee applies only to profit above your
                  account&apos;s prior high &mdash; on a high-watermark basis you never pay twice
                  for the same gain, and you pay nothing on losses or while recovering toward a
                  prior peak. Display only; no money moves pre-license.
                </p>
                <div className="grid gap-4 sm:grid-cols-3">
                  <FeeStat
                    label="Gross (before fee)"
                    primary={fmtUsd(endingEquity)}
                    secondary={`${fmtPct(investorReturn)} return`}
                    tone={investorReturn >= 0 ? 'pos' : 'neg'}
                  />
                  <FeeStat
                    label="Performance fee"
                    primary={`−${fmtUsd(totalFee)}`}
                    secondary={
                      effectiveFeeRate > 0
                        ? `${(effectiveFeeRate * 100).toFixed(1)}% of gross profit`
                        : 'no profit to charge'
                    }
                    tone="fee"
                  />
                  <FeeStat
                    label="Net to you (after fee)"
                    primary={fmtUsd(netEndingEquity)}
                    secondary={`${fmtPct(netReturn)} return`}
                    tone={netReturn >= 0 ? 'pos' : 'neg'}
                  />
                </div>
              </div>
            </section>

            <section className="border-t border-line">
              <div className="container-wide py-6">
                <Card>
                  <CardHeader>
                    <CardTitle>Side-by-side equity curve</CardTitle>
                    <p className="text-sm text-ink-muted">
                      All series plot in return %, so they overlay exactly: the trader in brass,
                      your mirrored account dashed, and your return after the performance fee in
                      the dotted line.
                    </p>
                  </CardHeader>
                  <CardContent>
                    <MirrorEquityChart
                      points={equityPoints}
                      traderStartingEquity={Number(replay.trader_starting_equity)}
                      investorAllocation={allocation}
                    />
                  </CardContent>
                </Card>
              </div>
            </section>

            <section className="border-t border-line">
              <div className="container-wide py-6">
                <h2 className="display text-2xl font-bold tracking-tight text-ink mb-3">Mirrored trade ledger</h2>
                <p className="text-sm text-ink-muted mb-4">
                  Every executed trade in the trader&apos;s chain, scaled to your allocation.
                  Quantities are fractional (we&apos;ll route via the Alpaca Broker API at launch).
                </p>
                <div className="overflow-hidden rounded-xl border border-line shadow-soft">
                  <table className="w-full text-sm">
                    <thead className="bg-canvas-alt text-xs uppercase tracking-wider text-ink-subtle">
                      <tr>
                        <th className="text-left p-3 w-10">#</th>
                        <th className="text-left p-3">Executed</th>
                        <th className="text-left p-3">Instrument</th>
                        <th className="text-left p-3">Side</th>
                        <th className="text-right p-3">Trader qty</th>
                        <th className="text-right p-3">Your qty</th>
                        <th className="text-right p-3">Price</th>
                        <th className="text-right p-3">Your PnL</th>
                      </tr>
                    </thead>
                    <tbody className="nums">
                      {replay.trades.slice(-50).reverse().map((t) => (
                        <tr key={t.chain_index} className="border-t border-ink/5">
                          <td className="p-3 text-ink-subtle">{t.chain_index}</td>
                          <td className="p-3 text-xs">
                            {new Date(t.executed_at).toISOString().slice(0, 10)}
                          </td>
                          <td className="p-3 font-medium">{t.instrument}</td>
                          <td
                            className={
                              'p-3 text-xs ' +
                              (t.side === 'buy' ? 'text-success' : 'text-danger')
                            }
                          >
                            {t.side.toUpperCase()}
                          </td>
                          <td className="p-3 text-right">{Number(t.trader_qty).toLocaleString(undefined, { maximumFractionDigits: 2 })}</td>
                          <td className="p-3 text-right font-semibold">
                            {Number(t.investor_qty).toLocaleString(undefined, { maximumFractionDigits: 4 })}
                          </td>
                          <td className="p-3 text-right">${Number(t.price).toFixed(2)}</td>
                          <td
                            className={
                              'p-3 text-right ' +
                              (Number(t.realized_pnl_investor) > 0
                                ? 'text-success'
                                : Number(t.realized_pnl_investor) < 0
                                  ? 'text-danger'
                                  : 'text-ink-subtle')
                            }
                          >
                            {Number(t.realized_pnl_investor) === 0
                              ? '-'
                              : fmtUsd(Number(t.realized_pnl_investor))}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {replay.trades.length > 50 && (
                  <p className="text-xs text-ink-subtle mt-2">
                    Showing most recent 50 of {replay.trades.length.toLocaleString()} trades.
                  </p>
                )}
              </div>
            </section>

            <section className="border-t border-line bg-canvas-alt">
              <div className="container-wide py-6 text-sm text-ink-muted">
                <p className="font-medium text-ink">Simulation, not execution.</p>
                <p className="mt-1 leading-relaxed">
                  Pre-license, no money moves through Sisul. This dashboard projects what your
                  account would have done if it had mirrored {trader.displayName}&apos;s
                  trades over the chain&apos;s history at your allocation amount. The exact
                  same engine code runs the live mirror at launch.
                </p>
              </div>
            </section>
          </>
        )}
      </main>
      <SiteFooter />
    </>
  );
}

function Stat({
  label,
  value,
  positive,
  large,
}: {
  label: string;
  value: string;
  positive?: boolean;
  large?: boolean;
}) {
  const valueCls =
    positive === undefined ? 'text-ink' : positive ? 'text-success' : 'text-danger';
  return (
    <div className="rounded-xl border border-line bg-canvas-card p-4 shadow-soft">
      <p className="text-xs uppercase tracking-wider text-ink-subtle">{label}</p>
      <p className={`mt-1 ${large ? 'text-2xl' : 'text-lg'} font-semibold nums ${valueCls}`}>
        {value}
      </p>
    </div>
  );
}

function FeeStat({
  label,
  primary,
  secondary,
  tone,
}: {
  label: string;
  primary: string;
  secondary: string;
  tone: 'pos' | 'neg' | 'fee';
}) {
  const cls = tone === 'pos' ? 'text-success' : tone === 'neg' ? 'text-danger' : 'text-ink';
  return (
    <div className="rounded-xl border border-line bg-canvas-card p-4 shadow-soft">
      <p className="text-xs uppercase tracking-wider text-ink-subtle">{label}</p>
      <p className={`mt-1 text-2xl font-semibold nums ${cls}`}>{primary}</p>
      <p className="mt-0.5 text-xs text-ink-subtle nums">{secondary}</p>
    </div>
  );
}
