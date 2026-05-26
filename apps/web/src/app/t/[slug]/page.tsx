import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { prisma } from '@/lib/db';
import { verifyTrader } from '@/lib/engine';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { VerificationBadge } from '@/components/verification-badge';
import { PerformanceChart, type EquityPoint } from '@/components/performance-chart';
import { fmtPct, fmtPctUnsigned, fmtRatio, fmtUsd, shortHash } from '@/lib/utils';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { ExpressInterest } from '@/components/express-interest';
import { getSession } from '@/lib/auth';

type Params = { slug: string };

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { slug } = await params;
  const trader = await prisma.traderProfile.findUnique({ where: { publicSlug: slug } });
  if (!trader) return { title: 'Not found' };
  return {
    title: `${trader.displayName} — Verified trader`,
    description:
      trader.bio || 'Cryptographically verified algorithmic trading track record on tim.',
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

  // Aggregate interest: count and total $ from non-withdrawn intents. Both
  // shown publicly (anonymized) as a demand signal.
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

  // Investor's own existing intent (if any) to prefill the form.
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
  if (session) {
    myInvestor = await prisma.investorProfile.findUnique({
      where: { userId: session.user.id },
    });
    if (myInvestor) {
      const ai = await prisma.allocationIntent.findUnique({
        where: {
          investorId_traderId: { investorId: myInvestor.id, traderId: trader.id },
        },
        include: { letterOfIntent: { select: { id: true } } },
      });
      if (ai) {
        myIntent = {
          amountUsd: Number(ai.amountUsd),
          notes: ai.notes,
          status: ai.status,
          loiId: ai.letterOfIntent?.id ?? null,
        };
      }
    }
  }
  const canExpress = !!myInvestor && myInvestor.accreditedStatus !== 'unverified';

  // Aggregate signed-LOI count for a stronger public demand signal (anonymized).
  const signedLoiCount = await prisma.allocationIntent.count({
    where: { traderId: trader.id, status: 'loi_signed' },
  });

  // Pull trades through the engine so the verification status reflects the
  // engine's view, not our own DB read. This is the same path a third-party
  // verifier would walk.
  let verifyResult: Awaited<ReturnType<typeof verifyTrader>> | null = null;
  let engineError: string | null = null;
  try {
    verifyResult = await verifyTrader(slug);
  } catch (err) {
    engineError = err instanceof Error ? err.message : 'engine unavailable';
  }

  // Build the equity curve from the engine's trade list (Phase 0: replay the
  // FIFO PnL client-side; matches the engine's analytics module).
  const equityPoints: EquityPoint[] = verifyResult ? buildEquityCurve(verifyResult.trades) : [];

  return (
    <>
      <SiteHeader />
      <main className="flex-1">
        {trader.isDemoSeed && (
          <div className="bg-accent text-accent-fg">
            <div className="container-wide py-2 text-sm flex items-center justify-between flex-wrap gap-2">
              <span>
                <strong>Demo profile.</strong> Trades are synthetic, seeded for product demos.
                The hash chain is real and verifiable; no money was managed.
              </span>
              <Link href="/how-it-works" className="underline hover:no-underline">
                How verification works
              </Link>
            </div>
          </div>
        )}

        <header className="border-b border-ink/10">
          <div className="container-wide py-10">
            <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-6">
              <div>
                <p className="text-xs uppercase tracking-widest text-ink-subtle font-semibold">
                  Verified trader
                </p>
                <h1 className="text-3xl md:text-4xl font-semibold tracking-tight mt-1">
                  {trader.displayName}
                </h1>
                <p className="mt-2 text-ink-muted max-w-2xl leading-relaxed">{trader.bio}</p>
              </div>
              <div className="flex flex-col gap-2 md:items-end">
                <Button asChild variant="outline" size="sm">
                  <Link href={`/verify/${slug}`}>
                    Verify chain <ChevronRight className="h-3 w-3" />
                  </Link>
                </Button>
                <p className="text-xs text-ink-subtle">
                  Performance fee split: <span className="nums">{(Number(trader.performanceFeeShare) * 100).toFixed(0)}% / 80%</span>
                </p>
              </div>
            </div>
          </div>
        </header>

        <section className="border-b border-ink/10">
          <div className="container-wide py-8">
            {verifyResult ? (
              <VerificationBadge
                isValid={verifyResult.is_valid}
                chainLength={verifyResult.chain_length}
                rootHash={verifyResult.root_hash}
                verifyHref={`/verify/${slug}`}
              />
            ) : (
              <div className="rounded-lg border border-ink/15 bg-canvas-alt p-4">
                <p className="font-semibold text-ink">Engine unavailable</p>
                <p className="text-sm text-ink-muted mt-1">
                  Could not reach the verification engine. {engineError}
                </p>
              </div>
            )}
          </div>
        </section>

        <section className="border-b border-ink/10">
          <div className="container-wide py-6 grid gap-4 md:grid-cols-3">
            <div className="md:col-span-2">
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
            </div>
            <div>
              <div className="rounded-lg border border-ink/10 bg-canvas p-4 h-full">
                <p className="text-xs uppercase tracking-wider text-ink-subtle">Demand signal</p>
                <p className="mt-2 text-2xl font-semibold nums">
                  {interestCount} investor{interestCount === 1 ? '' : 's'}
                </p>
                <p className="text-sm text-ink-muted mt-1">
                  expressed combined interest of{' '}
                  <span className="nums font-medium text-ink">{fmtUsd(interestTotal)}</span>
                </p>
                {signedLoiCount > 0 && (
                  <p className="text-xs text-success mt-2 font-medium">
                    {signedLoiCount} signed Letter{signedLoiCount === 1 ? '' : 's'} of Intent
                  </p>
                )}
              </div>
            </div>
          </div>
        </section>

        <section>
          <div className="container-wide py-10 grid gap-10 md:grid-cols-3">
            <div className="md:col-span-2">
              <Card>
                <CardHeader>
                  <CardTitle>Equity curve</CardTitle>
                  <p className="text-sm text-ink-muted">
                    Computed from {verifyResult?.chain_length ?? snapshot?.tradeCount ?? 0} verified
                    trades. Starting equity $100,000 (illustrative).
                  </p>
                </CardHeader>
                <CardContent>
                  {equityPoints.length > 0 ? (
                    <PerformanceChart points={equityPoints} startingEquity={100_000} />
                  ) : (
                    <p className="text-sm text-ink-muted py-12 text-center">
                      No trades yet.
                    </p>
                  )}
                </CardContent>
              </Card>
            </div>

            <div className="space-y-4">
              <MetricCard
                label="Total return"
                value={fmtPct(snapshot ? Number(snapshot.totalReturn ?? 0) : 0)}
                tone={snapshot && Number(snapshot.totalReturn ?? 0) >= 0 ? 'positive' : 'negative'}
              />
              <MetricCard
                label="Monthly return"
                value={fmtPct(snapshot?.monthlyReturn ? Number(snapshot.monthlyReturn) : null)}
              />
              <MetricCard
                label="Sharpe (annualized)"
                value={fmtRatio(snapshot?.sharpe ? Number(snapshot.sharpe) : null)}
              />
              <MetricCard
                label="Sortino (annualized)"
                value={fmtRatio(snapshot?.sortino ? Number(snapshot.sortino) : null)}
              />
              <MetricCard
                label="Max drawdown"
                value={fmtPctUnsigned(snapshot?.maxDrawdown ? Number(snapshot.maxDrawdown) : 0)}
                tone="negative"
              />
              <MetricCard
                label="Win rate"
                value={fmtPctUnsigned(snapshot?.winRate ? Number(snapshot.winRate) : null, 1)}
              />
              <MetricCard
                label="Trades in chain"
                value={(snapshot?.tradeCount ?? verifyResult?.chain_length ?? 0).toLocaleString()}
              />
              <MetricCard
                label="Current equity"
                value={fmtUsd(snapshot ? Number(snapshot.equity) : null, 0)}
              />
            </div>
          </div>
        </section>

        <section className="border-t border-ink/10">
          <div className="container-wide py-10">
            <h2 className="text-xl font-semibold tracking-tight">Strategy</h2>
            <p className="mt-3 text-ink-muted leading-relaxed max-w-3xl">
              {trader.strategyDescription || 'No strategy description provided.'}
            </p>
          </div>
        </section>

        {anchor && (
          <section className="border-t border-ink/10 bg-canvas-alt">
            <div className="container-wide py-10">
              <h2 className="text-xl font-semibold tracking-tight">Latest verification anchor</h2>
              <div className="mt-4 grid gap-3 text-sm md:grid-cols-2 lg:grid-cols-4 nums">
                <KV label="Root hash" value={shortHash(anchor.rootHash, 10, 6)} mono />
                <KV
                  label="Trade range"
                  value={`#${anchor.tradeRangeStart} – #${anchor.tradeRangeEnd}`}
                />
                <KV label="Anchored at" value={new Date(anchor.anchoredAt).toLocaleString()} />
                <KV label="Bitcoin confirmed" value={anchor.confirmed ? 'Yes' : 'Pending'} />
              </div>
              {verifyResult && verifyResult.chain_length > anchor.tradeRangeEnd + 1 && (
                <p className="mt-4 text-xs text-ink-subtle">
                  Note: {verifyResult.chain_length - anchor.tradeRangeEnd - 1} trade
                  {verifyResult.chain_length - anchor.tradeRangeEnd - 1 === 1 ? '' : 's'}{' '}
                  recorded after this anchor. The newer trades are chain-linked but not yet
                  anchored to Bitcoin — re-anchoring is scheduled for the next batch.
                </p>
              )}
            </div>
          </section>
        )}
      </main>
      <SiteFooter />
    </>
  );
}

function MetricCard({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: 'positive' | 'negative';
}) {
  const valueClass =
    tone === 'positive' ? 'text-success' : tone === 'negative' ? 'text-danger' : 'text-ink';
  return (
    <div className="rounded-lg border border-ink/10 bg-canvas p-4">
      <p className="text-xs uppercase tracking-wider text-ink-subtle">{label}</p>
      <p className={`mt-1 text-xl font-semibold nums ${valueClass}`}>{value}</p>
    </div>
  );
}

function KV({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <p className="text-xs uppercase tracking-wider text-ink-subtle">{label}</p>
      <p className={`mt-1 ${mono ? 'nums text-xs' : ''}`}>{value}</p>
    </div>
  );
}

/**
 * FIFO equity-curve reconstruction. Mirrors `engine.analytics.equity_curve`
 * so the chart on this page is a faithful reflection of the engine's view.
 * If the two ever diverge, we should fix it here, not invent new behavior.
 */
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
