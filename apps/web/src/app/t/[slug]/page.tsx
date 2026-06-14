import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { prisma } from '@/lib/db';
import { verifyTrader } from '@/lib/engine';
import { VerificationBadge } from '@/components/verification-badge';
import { PerformanceChart, type EquityPoint } from '@/components/performance-chart';
import { InstrumentBreakdown } from '@/components/instrument-breakdown';
import { deriveMetrics, fmtHoldingPeriod } from '@/lib/derived-metrics';
import { fmtPct, fmtPctUnsigned, fmtRatio, fmtUsd, shortHash } from '@/lib/utils';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { ExpressInterest } from '@/components/express-interest';
import { CornerTicks } from '@/components/ui/corner-ticks';
import { PaperInvestButton } from '@/components/paper-invest-button';
import { WatchButton } from '@/components/watch-button';
import { DemoSeedBanner } from '@/components/demo-seed-banner';
import { getSession } from '@/lib/auth';

type Params = { slug: string };

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { slug } = await params;
  const trader = await prisma.traderProfile.findUnique({ where: { publicSlug: slug } });
  if (!trader) return { title: 'Not found' };
  return {
    title: `${trader.displayName}: verified trader`,
    description:
      trader.bio || 'Cryptographically verified algorithmic trading track record on Sisul.',
  };
}

export default async function TraderProfilePage({ params }: { params: Promise<Params> }) {
  const { slug } = await params;

  const [trader, session] = await Promise.all([
    prisma.traderProfile.findUnique({
      where: { publicSlug: slug },
      include: {
        performanceSnapshots: { orderBy: { asOf: 'desc' }, take: 1 },
        verificationAnchors: { orderBy: { anchoredAt: 'desc' }, take: 1 },
      },
    }),
    getSession(),
  ]);
  if (!trader) notFound();

  const snapshot = trader.performanceSnapshots[0] ?? null;
  const anchor = trader.verificationAnchors[0] ?? null;

  const intents = await prisma.allocationIntent.aggregate({
    where: {
      traderId: trader.id,
      status: { in: ['interest', 'loi_requested', 'loi_signed'] },
    },
    _count: { id: true },
    _sum: { amountUsd: true },
  });
  const interestCount = intents._count.id;
  const interestTotal = intents._sum.amountUsd ? Number(intents._sum.amountUsd) : 0;

  let myInvestor = null;
  let myIntent: {
    amountUsd: number;
    notes: string | null;
    status:
      | 'interest'
      | 'loi_requested'
      | 'loi_signed'
      | 'withdrawn'
      | 'active'
      | 'closed';
    loiId: string | null;
  } | null = null;
  let isWatching = false;
  let hasPaperMirror = false;
  if (session) {
    const paperMirror = await prisma.paperAccount.findUnique({
      where: {
        userId_traderId_kind: { userId: session.user.id, traderId: trader.id, kind: 'investor' },
      },
      select: { id: true },
    });
    hasPaperMirror = !!paperMirror;
    myInvestor = await prisma.investorProfile.findUnique({
      where: { userId: session.user.id },
    });
    if (myInvestor) {
      const [ai, watch] = await Promise.all([
        prisma.allocationIntent.findUnique({
          where: {
            investorId_traderId: { investorId: myInvestor.id, traderId: trader.id },
          },
          include: { letterOfIntent: { select: { id: true } } },
        }),
        prisma.watchlistItem.findUnique({
          where: {
            investorId_traderId: { investorId: myInvestor.id, traderId: trader.id },
          },
        }),
      ]);
      if (ai) {
        myIntent = {
          amountUsd: Number(ai.amountUsd),
          notes: ai.notes,
          status: ai.status,
          loiId: ai.letterOfIntent?.id ?? null,
        };
      }
      isWatching = !!watch;
    }
  }
  const canExpress = !!myInvestor && myInvestor.accreditedStatus !== 'unverified';
  // Watching requires an investor profile. A signed-in user without one is
  // routed to onboarding, never to /sign-in (which reads as a logout).
  const watchGate = myInvestor ? 'ready' : session ? 'needs-onboarding' : 'signed-out';
  // Watcher count includes the requesting user; useful as a social-proof signal.
  const watcherCount = await prisma.watchlistItem.count({ where: { traderId: trader.id } });

  const signedLoiCount = await prisma.allocationIntent.count({
    where: { traderId: trader.id, status: 'loi_signed' },
  });

  let verifyResult: Awaited<ReturnType<typeof verifyTrader>> | null = null;
  let engineError: string | null = null;
  try {
    verifyResult = await verifyTrader(slug);
  } catch (err) {
    engineError = err instanceof Error ? err.message : 'engine unavailable';
  }

  const equityPoints: EquityPoint[] = verifyResult ? buildEquityCurve(verifyResult.trades) : [];
  const totalReturn = snapshot ? Number(snapshot.totalReturn ?? 0) : 0;
  const isUp = totalReturn >= 0;

  // On-the-fly derived metrics: Calmar + holding period. Recomputes whenever
  // the chain extends; no batch job to wait for.
  const derived = verifyResult
    ? deriveMetrics(
        verifyResult.trades,
        snapshot?.totalReturn ? Number(snapshot.totalReturn) : null,
        snapshot?.maxDrawdown ? Number(snapshot.maxDrawdown) : null,
      )
    : null;

  return (
    <>
      <SiteHeader />
      <main id="main" className="flex-1">
        {trader.isDemoSeed && <DemoSeedBanner />}

        {/* Hero */}
        <header className="border-b border-line">
          <div className="container-wide pt-14 pb-10 md:pt-16 md:pb-12">
            <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
              <div className="min-w-0">
                <p className="kicker rise mb-4" style={{ animationDelay: '40ms' }}>
                  Verified trader
                </p>
                <h1
                  className="display rise text-4xl leading-[1.03] text-ink md:text-5xl"
                  style={{ animationDelay: '120ms' }}
                >
                  {trader.displayName}
                </h1>
                <p
                  className="rise mt-5 max-w-2xl text-lg leading-relaxed text-ink-muted"
                  style={{ animationDelay: '220ms' }}
                >
                  {trader.bio}
                </p>
                {anchor && (
                  <p
                    className="nums rise mt-4 text-[11px] tracking-tight text-ink-subtle"
                    style={{ animationDelay: '300ms' }}
                  >
                    chain {shortHash(anchor.rootHash)} · anchored{' '}
                    {anchor.anchoredAt.toISOString().slice(0, 10)} ·{' '}
                    {(snapshot?.tradeCount ?? verifyResult?.chain_length ?? 0).toLocaleString()}{' '}
                    trades
                  </p>
                )}
              </div>
              <div className="flex shrink-0 flex-col gap-3 text-sm lg:items-end">
                <WatchButton
                  traderSlug={slug}
                  initiallyWatching={isWatching}
                  gate={watchGate}
                />
                <Link
                  href={`/t/${slug}/stress` as `/t/${string}/stress`}
                  className="font-medium text-accent-muted underline-offset-4 hover:underline"
                >
                  Stress test →
                </Link>
                <Link
                  href={`/verify/${slug}`}
                  className="font-medium text-accent-muted underline-offset-4 hover:underline"
                >
                  Verify chain independently
                </Link>
                <p className="text-xs text-ink-subtle">
                  Trader keeps{' '}
                  <span className="nums text-ink-muted">
                    {(Number(trader.performanceFeeShare) * 100).toFixed(0)}%
                  </span>{' '}
                  of profits.
                </p>
              </div>
            </div>

            <div aria-hidden className="ruler mt-10" />

            {/* KPI strip, framed as a measured artifact */}
            <div className="group relative mt-6">
              <CornerTicks />
              <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line md:grid-cols-3 lg:grid-cols-6">
              <Kpi
                label="12-mo return"
                value={fmtPct(snapshot ? Number(snapshot.totalReturn ?? 0) : 0)}
                tone={isUp ? 'positive' : 'negative'}
                large
              />
              <Kpi
                label="Sharpe"
                value={fmtRatio(snapshot?.sharpe ? Number(snapshot.sharpe) : null)}
              />
              <Kpi
                label="Sortino"
                value={fmtRatio(snapshot?.sortino ? Number(snapshot.sortino) : null)}
              />
              <Kpi
                label="Max drawdown"
                value={fmtPctUnsigned(snapshot?.maxDrawdown ? Number(snapshot.maxDrawdown) : 0)}
                tone="negative"
              />
              <Kpi
                label="Win rate"
                value={fmtPctUnsigned(snapshot?.winRate ? Number(snapshot.winRate) : null, 1)}
              />
              <Kpi
                label="Trades"
                value={(snapshot?.tradeCount ?? verifyResult?.chain_length ?? 0).toLocaleString()}
              />
              </div>
            </div>
          </div>
        </header>

        {/* Verification + interest */}
        <section className="border-b border-line">
          <div className="container-wide py-8 grid gap-5 md:grid-cols-3">
            <div className="md:col-span-2 space-y-4">
              {verifyResult ? (
                <VerificationBadge
                  isValid={verifyResult.is_valid}
                  chainLength={verifyResult.chain_length}
                  rootHash={verifyResult.root_hash}
                  verifyHref={`/verify/${slug}`}
                />
              ) : (
                <div className="rounded-xl border border-line bg-canvas-card p-4">
                  <p className="font-semibold text-ink">Engine unavailable</p>
                  <p className="mt-1 text-sm text-ink-muted">
                    Could not reach the verification engine. {engineError}
                  </p>
                </div>
              )}
              <ExpressInterest
                traderSlug={slug}
                traderName={trader.displayName}
                isSignedIn={!!session}
                canExpress={canExpress}
                existingAmount={myIntent?.amountUsd ?? null}
                existingNotes={myIntent?.notes ?? null}
                existingStatus={myIntent?.status ?? null}
                existingLoiId={myIntent?.loiId ?? null}
              />
              <PaperInvestButton
                traderSlug={slug}
                traderName={trader.displayName}
                isSignedIn={!!session}
                alreadyInvested={hasPaperMirror}
              />
            </div>
            <div className="rounded-xl border border-line bg-canvas-card p-5">
              <p className="label">Interest to date</p>
              <p className="nums mt-3 text-3xl font-bold leading-none tracking-tight text-ink">
                {interestCount}
                <span className="ml-2 text-sm font-normal text-ink-muted">
                  investor{interestCount === 1 ? '' : 's'}
                </span>
              </p>
              <p className="text-sm text-ink-muted mt-3">
                <span className="nums text-ink">{fmtUsd(interestTotal)}</span> combined.
                {signedLoiCount > 0 && (
                  <>
                    {' '}
                    <span className="text-success">
                      <span className="nums">{signedLoiCount}</span> signed LOI
                      {signedLoiCount === 1 ? '' : 's'}.
                    </span>
                  </>
                )}
              </p>
              {watcherCount > 0 && (
                <p className="text-xs text-ink-subtle mt-2">
                  <span className="nums">{watcherCount}</span> watcher
                  {watcherCount === 1 ? '' : 's'}.
                </p>
              )}
            </div>
          </div>
        </section>

        {/* Equity curve + metric grid */}
        <section className="border-b border-line">
          <div className="container-wide py-12 grid gap-10 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <div className="rounded-xl border border-line bg-canvas-card p-5">
                <div className="px-1 pb-4">
                  <h2 className="display text-xl text-ink">Equity curve</h2>
                  <p className="text-sm text-ink-subtle mt-1">
                    Computed from{' '}
                    <span className="nums text-ink-muted">
                      {verifyResult?.chain_length ?? snapshot?.tradeCount ?? 0}
                    </span>{' '}
                    verified trades · starting equity{' '}
                    <span className="nums text-ink-muted">$100,000</span>{' '}
                    illustrative. Scrub to read any point; switch ranges to zoom.
                  </p>
                </div>
                <div className="-mx-1">
                  {equityPoints.length > 0 ? (
                    <PerformanceChart points={equityPoints} startingEquity={100_000} />
                  ) : (
                    <p className="text-sm text-ink-muted py-12 text-center">No trades yet.</p>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 content-start gap-px overflow-hidden rounded-xl border border-line bg-line">
              <DetailMetric
                label="Total return"
                value={fmtPct(snapshot ? Number(snapshot.totalReturn ?? 0) : 0)}
                tone={isUp ? 'positive' : 'negative'}
              />
              <DetailMetric
                label="Monthly return"
                value={fmtPct(snapshot?.monthlyReturn ? Number(snapshot.monthlyReturn) : null)}
              />
              <DetailMetric
                label="Sharpe"
                value={fmtRatio(snapshot?.sharpe ? Number(snapshot.sharpe) : null)}
              />
              <DetailMetric
                label="Sortino"
                value={fmtRatio(snapshot?.sortino ? Number(snapshot.sortino) : null)}
              />
              <DetailMetric
                label="Max drawdown"
                value={fmtPctUnsigned(snapshot?.maxDrawdown ? Number(snapshot.maxDrawdown) : 0)}
                tone="negative"
              />
              <DetailMetric
                label="Win rate"
                value={fmtPctUnsigned(snapshot?.winRate ? Number(snapshot.winRate) : null, 1)}
              />
              <DetailMetric
                label="Trades in chain"
                value={(snapshot?.tradeCount ?? verifyResult?.chain_length ?? 0).toLocaleString()}
              />
              <DetailMetric
                label="Current equity"
                value={fmtUsd(snapshot ? Number(snapshot.equity) : null, 0)}
              />
              <DetailMetric
                label="Calmar"
                value={fmtRatio(derived?.calmar ?? null)}
                tone={(derived?.calmar ?? 0) > 1 ? 'positive' : undefined}
              />
              <DetailMetric
                label="Median hold"
                value={fmtHoldingPeriod(derived?.medianHoldingDays ?? null)}
              />
            </div>
          </div>
        </section>

        {/* Strategy + instrument breakdown */}
        <section className="border-b border-line">
          <div className="container-wide py-14">
            <div className="grid gap-10 md:grid-cols-12">
              <div className="md:col-span-4">
                <h2 className="display text-2xl font-bold tracking-tight text-ink">
                  Strategy
                </h2>
                <p className="mt-2 text-sm text-ink-subtle">
                  In the trader&apos;s own words.
                </p>
              </div>
              <div className="md:col-span-8 space-y-10">
                <p className="text-ink leading-relaxed text-[15px] whitespace-pre-line">
                  {trader.strategyDescription || 'No strategy description provided.'}
                </p>
                {verifyResult && verifyResult.trades.length > 0 && (
                  <InstrumentBreakdown trades={verifyResult.trades} />
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Anchor */}
        {anchor && (
          <section>
            <div className="container-wide py-14">
              <div className="grid gap-10 md:grid-cols-12">
                <div className="md:col-span-4">
                  <h2 className="display text-2xl font-bold tracking-tight text-ink">
                    Latest Bitcoin commitment
                  </h2>
                  <p className="mt-2 text-sm text-ink-subtle leading-relaxed">
                    Every batch is committed to the Bitcoin blockchain via
                    OpenTimestamps. The root hash mathematically pins history at the
                    anchor time.
                  </p>
                </div>
                <div className="md:col-span-8">
                  <dl className="border-t border-line text-sm">
                    <AnchorRow label="Root hash" value={shortHash(anchor.rootHash, 12, 6)} mono />
                    <AnchorRow
                      label="Trade range"
                      value={`#${anchor.tradeRangeStart} to #${anchor.tradeRangeEnd}`}
                    />
                    <AnchorRow
                      label="Anchored at"
                      value={new Date(anchor.anchoredAt).toLocaleString()}
                    />
                    <AnchorRow
                      label="Bitcoin confirmed"
                      value={anchor.confirmed ? 'Yes' : 'Pending'}
                      tone={anchor.confirmed ? 'positive' : undefined}
                    />
                  </dl>
                  {verifyResult && verifyResult.chain_length > anchor.tradeRangeEnd + 1 && (
                    <p className="mt-5 text-xs text-ink-subtle italic">
                      <span className="nums">
                        {verifyResult.chain_length - anchor.tradeRangeEnd - 1}
                      </span>{' '}
                      trade
                      {verifyResult.chain_length - anchor.tradeRangeEnd - 1 === 1 ? '' : 's'}{' '}
                      recorded after this anchor, chain-linked but not yet anchored to
                      Bitcoin. Re-anchoring runs on the next batch.
                    </p>
                  )}
                </div>
              </div>
            </div>
          </section>
        )}
      </main>
      <SiteFooter />
    </>
  );
}

function Kpi({
  label,
  value,
  tone,
  large,
}: {
  label: string;
  value: string;
  tone?: 'positive' | 'negative';
  large?: boolean;
}) {
  const valueCls =
    tone === 'positive' ? 'text-success' : tone === 'negative' ? 'text-danger' : 'text-ink';
  return (
    <div
      className={
        'bg-canvas-card px-5 py-4 ' + (large ? 'col-span-2 md:col-span-1' : '')
      }
    >
      <p className="label">{label}</p>
      <p
        className={`mt-2 ${large ? 'text-2xl md:text-3xl' : 'text-xl md:text-2xl'} nums font-bold leading-none tracking-tight ${valueCls}`}
      >
        {value}
      </p>
    </div>
  );
}

function DetailMetric({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: 'positive' | 'negative';
}) {
  const valueCls =
    tone === 'positive' ? 'text-success' : tone === 'negative' ? 'text-danger' : 'text-ink';
  return (
    <div className="bg-canvas-card px-4 py-4">
      <p className="label">{label}</p>
      <p className={`nums mt-2 text-lg font-bold leading-none tracking-tight ${valueCls}`}>
        {value}
      </p>
    </div>
  );
}

function AnchorRow({
  label,
  value,
  mono,
  tone,
}: {
  label: string;
  value: string;
  mono?: boolean;
  tone?: 'positive';
}) {
  const valueCls = tone === 'positive' ? 'text-success' : 'text-ink';
  return (
    <div className="grid grid-cols-[10rem_1fr] gap-4 py-3 border-b border-line">
      <dt className="text-ink-subtle">{label}</dt>
      <dd className={mono ? `nums text-xs ${valueCls}` : valueCls}>{value}</dd>
    </div>
  );
}

function buildEquityCurve(
  trades: Awaited<ReturnType<typeof verifyTrader>>['trades'],
  startingEquity = 100_000,
): EquityPoint[] {
  const openLots: Map<string, Array<{ qty: number; price: number }>> = new Map();
  let cumulativePnl = 0;
  const out: EquityPoint[] = [];
  for (const t of trades) {
    const qty = Number(t.qty);
    const price = Number(t.price);
    const lots = openLots.get(t.instrument) ?? [];
    if (t.side === 'buy') {
      lots.push({ qty, price });
      openLots.set(t.instrument, lots);
    } else {
      let remaining = qty;
      while (remaining > 0 && lots.length > 0) {
        const lot = lots[0]!;
        const close = Math.min(remaining, lot.qty);
        cumulativePnl += close * (price - lot.price);
        remaining -= close;
        if (close === lot.qty) {
          lots.shift();
        } else {
          lot.qty -= close;
        }
      }
      if (lots.length === 0) openLots.delete(t.instrument);
      else openLots.set(t.instrument, lots);
    }
    out.push({ at: t.executed_at, equity: startingEquity + cumulativePnl });
  }
  return out;
}
