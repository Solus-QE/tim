import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireSession } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { PaperSimBanner } from '@/components/paper-sim-banner';
import {
  PaperFillsTable,
  PaperPositionsTable,
  PaperSnapshotStats,
  type PaperFillDisplay,
} from '@/components/paper-account-view';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PaperEquityChart } from '@/components/paper-equity-chart';
import { getPaperEquityCurve, getPaperQuotes } from '@/lib/engine';
import { derivePaperAccount, derivePaperEquityCurve, type LedgerFill, type TimedFill } from '@/lib/paper';
import { fmtUsd } from '@/lib/utils';

export const metadata: Metadata = {
  title: 'Paper mirror account',
  robots: { index: false },
};

type Params = { traderSlug: string };

export default async function PaperMirrorDetailPage({ params }: { params: Promise<Params> }) {
  const { traderSlug } = await params;
  const { user } = await requireSession();

  const trader = await prisma.traderProfile.findUnique({ where: { publicSlug: traderSlug } });
  if (!trader) notFound();

  const [account, desk] = await Promise.all([
    prisma.paperAccount.findUnique({
      where: { userId_traderId_kind: { userId: user.id, traderId: trader.id, kind: 'investor' } },
    }),
    prisma.paperAccount.findFirst({
      where: { traderId: trader.id, kind: 'trader' },
    }),
  ]);

  if (!account) {
    return (
      <>
        <SiteHeader />
        <main id="main" className="flex-1">
          <div className="container-narrow py-16">
            <h1 className="text-3xl font-semibold tracking-tight">
              No paper mirror for {trader.displayName}
            </h1>
            <p className="mt-3 text-ink-muted">
              Open a paper mirror from the trader&apos;s profile to start receiving scaled copies
              of their paper-desk orders.
            </p>
            <div className="mt-6 flex gap-3">
              <Button asChild>
                <Link href={`/t/${traderSlug}`}>Open trader profile</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/dashboard/paper">Paper dashboard</Link>
              </Button>
            </div>
          </div>
        </main>
        <SiteFooter />
      </>
    );
  }

  const fillRows = await prisma.paperFill.findMany({
    where: { accountId: account.id },
    orderBy: [{ filledAt: 'asc' }, { createdAt: 'asc' }],
  });

  const startingEquity = Number(account.startingEquityUsd);
  const ledger: TimedFill[] = fillRows.map((f) => ({
    symbol: f.symbol,
    side: f.side,
    qty: Number(f.qty),
    price: Number(f.price),
    realizedPnlUsd: Number(f.realizedPnlUsd),
    filledAt: f.filledAt.toISOString(),
  }));
  // Live marks for real-time unrealized PnL (best-effort; falls back to last fill).
  const marks: Record<string, number> = {};
  try {
    const q = await getPaperQuotes(Array.from(new Set(fillRows.map((f) => f.symbol))));
    for (const [sym, quote] of Object.entries(q.quotes)) marks[sym] = Number(quote.price);
  } catch {
    // engine / market data unavailable - derive falls back to last-fill prices
  }
  const snapshot = derivePaperAccount(startingEquity, ledger as LedgerFill[], marks);
  // Dynamic, evenly-spaced equity curve from the engine (Alpaca/mock bars), with
  // a fall back to the per-fill stepped curve if market data is unavailable.
  let curve: { at: string; equity: number }[] = [];
  if (fillRows.length > 0) {
    try {
      const r = await getPaperEquityCurve({
        startingEquity,
        fills: fillRows.map((f) => ({
          symbol: f.symbol,
          side: f.side,
          qty: Number(f.qty),
          price: Number(f.price),
          filledAt: f.filledAt.toISOString(),
        })),
      });
      curve = r.points.length > 0 ? r.points : derivePaperEquityCurve(startingEquity, ledger);
    } catch {
      curve = derivePaperEquityCurve(startingEquity, ledger);
    }
  }

  const display: PaperFillDisplay[] = fillRows
    .map((f) => ({
      id: f.id,
      symbol: f.symbol,
      side: f.side,
      qty: Number(f.qty),
      price: Number(f.price),
      realizedPnlUsd: Number(f.realizedPnlUsd),
      filledAt: f.filledAt.toISOString(),
    }))
    .reverse();

  const deskEquity = desk ? Number(desk.startingEquityUsd) : 100000;
  const mirrorRatio = deskEquity > 0 ? startingEquity / deskEquity : 0;

  return (
    <>
      <SiteHeader />
      <PaperSimBanner />
      <main id="main" className="flex-1">
        <header className="border-b border-line">
          <div className="container-wide py-8">
            <p className="text-xs uppercase tracking-widest text-accent-muted font-semibold">
              Paper mirror · Simulation
            </p>
            <h1 className="text-2xl md:text-3xl font-semibold tracking-tight mt-1">
              {trader.displayName}
            </h1>
            <p className="mt-1 text-sm text-ink-subtle max-w-2xl">
              Your paper account mirrors {trader.displayName}&apos;s paper-desk orders, scaled to
              your allocation. Positions and PnL are derived from the fill ledger. No money moves.
            </p>
            <div className="mt-3 flex items-center flex-wrap gap-4 text-sm text-ink-muted">
              <span>
                Paper allocation:{' '}
                <strong className="text-ink nums">{fmtUsd(startingEquity)}</strong>
              </span>
              <span>
                Mirror ratio:{' '}
                <strong className="text-ink nums">{(mirrorRatio * 100).toFixed(2)}%</strong>
              </span>
              <Link href={`/t/${traderSlug}`} className="text-accent-muted hover:underline">
                Trader profile →
              </Link>
              <Link href="/dashboard/paper" className="text-accent-muted hover:underline">
                All paper accounts →
              </Link>
            </div>
          </div>
        </header>

        <section>
          <div className="container-wide py-8">
            <PaperSnapshotStats snapshot={snapshot} />
          </div>
        </section>

        {curve.length > 0 && (
          <section className="border-t border-line">
            <div className="container-wide py-6">
              <Card>
                <CardHeader>
                  <CardTitle>Equity curve</CardTitle>
                  <p className="text-sm text-ink-muted">
                    Your paper account&apos;s equity after each mirrored fill. The dashed line is
                    your {fmtUsd(startingEquity)} starting allocation.
                  </p>
                </CardHeader>
                <CardContent>
                  <PaperEquityChart points={curve} baseline={startingEquity} />
                </CardContent>
              </Card>
            </div>
          </section>
        )}

        <section className="border-t border-line">
          <div className="container-wide py-8">
            <h2 className="display text-2xl font-bold tracking-tight text-ink mb-3">Positions</h2>
            <PaperPositionsTable snapshot={snapshot} />
          </div>
        </section>

        <section className="border-t border-line">
          <div className="container-wide py-8">
            <h2 className="display text-2xl font-bold tracking-tight text-ink mb-3">Fill ledger</h2>
            <p className="text-sm text-ink-muted mb-4">
              Every mirrored fill, scaled from {trader.displayName}&apos;s desk by your{' '}
              {(mirrorRatio * 100).toFixed(2)}% ratio, at the same price as the trader&apos;s desk
              fill - mirrors inherit the desk price, so you stay exactly proportional.
            </p>
            <PaperFillsTable fills={display} />
          </div>
        </section>

        <section className="border-t border-line bg-canvas-alt">
          <div className="container-wide py-6 text-sm text-ink-muted">
            <p className="font-medium text-ink">Simulation, not execution.</p>
            <p className="mt-1 leading-relaxed">
              Pre-license, no money moves through Sisul. This paper account illustrates the
              managed-SMA mirror mechanic on fake money: when the trader places a paper order, a
              proportionally-scaled copy lands here. The same engine code runs the live mirror at
              launch.
            </p>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
