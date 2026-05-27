import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { prisma } from '@/lib/db';
import { verifyTrader } from '@/lib/engine';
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

  return (
    <>
      <SiteHeader />
      <main className="flex-1">
        {trader.isDemoSeed && (
          <div className="border-b border-warn/20 bg-warn/5">
            <div className="container-wide py-2.5 text-xs md:text-sm flex items-center justify-between flex-wrap gap-2 text-warn">
              <span>
                <strong className="text-warn">Demo profile.</strong>{' '}
                <span className="text-warn/80">
                  Trades are synthetic, seeded for product demos. The hash chain is real
                  and verifiable; no money was managed.
                </span>
              </span>
              <Link
                href="/how-it-works"
                className="underline underline-offset-2 hover:no-underline text-warn/90"
              >
                How verification works →
              </Link>
            </div>
          </div>
        )}

        {/* Hero */}
        <header className="border-b border-line">
          <div className="container-wide pt-14 pb-10 md:pt-16 md:pb-12">
            <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-8">
              <div className="min-w-0">
                <span className="label">Verified trader</span>
                <h1 className="display mt-3 text-4xl md:text-5xl lg:text-[3.75rem] leading-[1.04] text-ink">
                  {trader.displayName}
                </h1>
                <p className="mt-5 text-ink-muted max-w-2xl leading-relaxed text-base md:text-lg">
                  {trader.bio}
                </p>
              </div>
              <div className="flex flex-col gap-2.5 shrink-0 lg:items-end">
                <Button asChild variant="outline" size="sm">
                  <Link href={`/verify/${slug}`}>
                    Verify chain independently <ChevronRight className="h-3 w-3" />
                  </Link>
                </Button>
                <p className="text-xs text-ink-subtle">
                  Performance fee split:{' '}
                  <span className="nums text-ink-muted">
                    {(Number(trader.performanceFeeShare) * 100).toFixed(0)}% / 80%
                  </span>
                </p>
              </div>
            </div>

            {/* KPI strip */}
            <div className="mt-10 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-px border-y border-line bg-line">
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
                <div className="rounded-lg border border-line bg-canvas-card p-4">
                  <p className="font-semibold text-ink">Engine unavailable</p>
                  <p className="text-sm text-ink-muted mt-1">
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
            </div>
            <div>
              <div className="border border-line p-5 h-full">
                <p className="label">Demand signal</p>
                <p className="mt-4 nums text-3xl font-medium tracking-tight leading-none">
                  {interestCount}
                  <span className="ml-1.5 text-sm text-ink-muted font-normal">
                    investor{interestCount === 1 ? '' : 's'}
                  </span>
                </p>
                <p className="text-sm text-ink-muted mt-3">
                  combined interest{' '}
                  <span className="nums font-medium text-ink">{fmtUsd(interestTotal)}</span>
                </p>
                {signedLoiCount > 0 && (
                  <div className="mt-4 pt-4 border-t border-line">
                    <p className="text-xs text-success">
                      <span className="nums font-medium">{signedLoiCount}</span> signed
                      Letter{signedLoiCount === 1 ? '' : 's'} of Intent
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Equity curve + metric grid */}
        <section className="border-b border-line">
          <div className="container-wide py-12 grid gap-10 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <div className="border border-line bg-canvas-alt/40">
                <div className="px-6 pt-5 pb-4 flex items-end justify-between gap-3 border-b border-line">
                  <div>
                    <p className="label">Equity curve</p>
                    <p className="text-sm text-ink-muted mt-2">
                      Computed from{' '}
                      <span className="nums text-ink">
                        {verifyResult?.chain_length ?? snapshot?.tradeCount ?? 0}
                      </span>{' '}
                      verified trades · starting equity{' '}
                      <span className="nums text-ink">$100,000</span> (illustrative).
                      Hover for date and value.
                    </p>
                  </div>
                  <div className="hidden md:block text-right shrink-0">
                    <p className="label">Current</p>
                    <p className="mt-2 nums font-medium text-ink text-lg leading-none">
                      {fmtUsd(snapshot ? Number(snapshot.equity) : null, 0)}
                    </p>
                  </div>
                </div>
                <div className="px-2 pt-3 pb-3">
                  {equityPoints.length > 0 ? (
                    <PerformanceChart points={equityPoints} startingEquity={100_000} />
                  ) : (
                    <p className="text-sm text-ink-muted py-12 text-center">No trades yet.</p>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-px bg-line border border-line content-start">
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
            </div>
          </div>
        </section>

        {/* Strategy */}
        <section className="border-b border-line">
          <div className="container-wide py-14 md:py-16">
            <div className="grid gap-10 md:grid-cols-12">
              <div className="md:col-span-4">
                <span className="label">Strategy</span>
                <h2 className="display mt-3 text-2xl md:text-3xl leading-[1.1] text-ink">
                  How {trader.displayName} trades.
                </h2>
              </div>
              <div className="md:col-span-8">
                <p className="text-ink-muted leading-relaxed text-[15px] whitespace-pre-line">
                  {trader.strategyDescription || 'No strategy description provided.'}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Anchor */}
        {anchor && (
          <section>
            <div className="container-wide py-14 md:py-16">
              <div className="grid gap-10 md:grid-cols-12">
                <div className="md:col-span-4">
                  <span className="label">On-chain anchor</span>
                  <h2 className="display mt-3 text-2xl md:text-3xl leading-[1.1] text-ink">
                    Latest Bitcoin commitment.
                  </h2>
                  <p className="mt-4 text-ink-muted leading-relaxed text-sm">
                    Every batch is committed to the Bitcoin blockchain via OpenTimestamps.
                    The root hash mathematically pins history at that moment.
                  </p>
                </div>
                <div className="md:col-span-8">
                  <div className="grid gap-px border border-line bg-line md:grid-cols-2">
                    <AnchorKV label="Root hash" value={shortHash(anchor.rootHash, 10, 6)} mono />
                    <AnchorKV
                      label="Trade range"
                      value={`#${anchor.tradeRangeStart} – #${anchor.tradeRangeEnd}`}
                    />
                    <AnchorKV
                      label="Anchored at"
                      value={new Date(anchor.anchoredAt).toLocaleString()}
                    />
                    <AnchorKV
                      label="Bitcoin confirmed"
                      value={anchor.confirmed ? 'Confirmed' : 'Pending'}
                      tone={anchor.confirmed ? 'positive' : undefined}
                    />
                  </div>
                  {verifyResult && verifyResult.chain_length > anchor.tradeRangeEnd + 1 && (
                    <p className="mt-4 text-xs text-ink-subtle">
                      Note:{' '}
                      <span className="nums text-ink-muted">
                        {verifyResult.chain_length - anchor.tradeRangeEnd - 1}
                      </span>{' '}
                      trade
                      {verifyResult.chain_length - anchor.tradeRangeEnd - 1 === 1 ? '' : 's'}{' '}
                      recorded after this anchor — chain-linked but not yet anchored to
                      Bitcoin. Re-anchoring is scheduled for the next batch.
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
    <div className={'bg-canvas px-5 py-4 ' + (large ? 'col-span-2 md:col-span-1' : '')}>
      <p className="text-[10px] uppercase tracking-[0.16em] text-ink-subtle font-medium">
        {label}
      </p>
      <p
        className={`mt-2 ${large ? 'text-2xl md:text-3xl' : 'text-xl md:text-2xl'} nums tracking-tight font-medium leading-none ${valueCls}`}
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
    <div className="bg-canvas px-4 py-4">
      <p className="text-[10px] uppercase tracking-[0.16em] text-ink-subtle font-medium">
        {label}
      </p>
      <p className={`mt-2 text-lg nums tracking-tight font-medium leading-none ${valueCls}`}>
        {value}
      </p>
    </div>
  );
}

function AnchorKV({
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
    <div className="bg-canvas px-5 py-4">
      <p className="text-[10px] uppercase tracking-[0.16em] text-ink-subtle font-medium">
        {label}
      </p>
      <p className={`mt-2 ${valueCls} ${mono ? 'nums text-sm' : 'text-sm font-medium'}`}>
        {value}
      </p>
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
