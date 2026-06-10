import type { Metadata } from 'next';
import Link from 'next/link';
import { requireSession } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { PaperSimBanner } from '@/components/paper-sim-banner';
import { PaperOrderForm } from '@/components/paper-order-form';
import {
  PaperFillsTable,
  PaperPositionsTable,
  PaperSnapshotStats,
  type PaperFillDisplay,
} from '@/components/paper-account-view';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { PaperEquityChart } from '@/components/paper-equity-chart';
import {
  derivePaperAccount,
  derivePaperEquityCurve,
  type LedgerFill,
  type PaperEquityPoint,
  type TimedFill,
} from '@/lib/paper';
import { fmtPct, fmtUsd } from '@/lib/utils';

export const metadata: Metadata = {
  title: 'Paper trading',
  robots: { index: false },
};

type FillRow = {
  id: string;
  symbol: string;
  side: 'buy' | 'sell';
  qty: unknown;
  price: unknown;
  realizedPnlUsd: unknown;
  filledAt: Date;
};

const toLedger = (f: FillRow): LedgerFill => ({
  symbol: f.symbol,
  side: f.side,
  qty: Number(f.qty),
  price: Number(f.price),
  realizedPnlUsd: Number(f.realizedPnlUsd),
});

const toDisplay = (f: FillRow): PaperFillDisplay => ({
  id: f.id,
  symbol: f.symbol,
  side: f.side,
  qty: Number(f.qty),
  price: Number(f.price),
  realizedPnlUsd: Number(f.realizedPnlUsd),
  filledAt: f.filledAt.toISOString(),
});

const toTimed = (f: FillRow): TimedFill => ({
  symbol: f.symbol,
  side: f.side,
  qty: Number(f.qty),
  price: Number(f.price),
  realizedPnlUsd: Number(f.realizedPnlUsd),
  filledAt: f.filledAt.toISOString(),
});

export default async function PaperDashboardPage() {
  const { user } = await requireSession();

  const traderProfile = await prisma.traderProfile.findUnique({ where: { userId: user.id } });

  // Trader desk (if the user runs one).
  let deskSnapshot = null;
  let deskFillsDisplay: PaperFillDisplay[] = [];
  let deskCurve: PaperEquityPoint[] = [];
  let deskStartingEquity = 100000;
  let subscriberCount = 0;
  let subscriberAllocation = 0;
  if (traderProfile) {
    const [desk, subs] = await Promise.all([
      prisma.paperAccount.findFirst({
        where: { traderId: traderProfile.id, kind: 'trader' },
      }),
      prisma.paperAccount.findMany({
        where: { traderId: traderProfile.id, kind: 'investor', status: 'active' },
        select: { startingEquityUsd: true },
      }),
    ]);
    subscriberCount = subs.length;
    subscriberAllocation = subs.reduce((s, a) => s + Number(a.startingEquityUsd), 0);
    if (desk) {
      deskStartingEquity = Number(desk.startingEquityUsd);
      const deskFills = await prisma.paperFill.findMany({
        where: { accountId: desk.id },
        orderBy: [{ filledAt: 'asc' }, { createdAt: 'asc' }],
      });
      deskSnapshot = derivePaperAccount(deskStartingEquity, deskFills.map(toLedger));
      deskCurve = derivePaperEquityCurve(deskStartingEquity, deskFills.map(toTimed));
      deskFillsDisplay = deskFills.map(toDisplay).reverse();
    }
  }

  // Investor mirror accounts (the user's paper subscriptions).
  const investorAccounts = await prisma.paperAccount.findMany({
    where: { userId: user.id, kind: 'investor' },
    include: { trader: { select: { displayName: true, publicSlug: true } } },
    orderBy: { createdAt: 'desc' },
  });
  const investorCards = await Promise.all(
    investorAccounts.map(async (acc) => {
      const fills = await prisma.paperFill.findMany({
        where: { accountId: acc.id },
        orderBy: [{ filledAt: 'asc' }, { createdAt: 'asc' }],
      });
      return { acc, snap: derivePaperAccount(Number(acc.startingEquityUsd), fills.map(toLedger)) };
    }),
  );

  const hasNothing = !traderProfile && investorAccounts.length === 0;

  return (
    <>
      <SiteHeader />
      <PaperSimBanner />
      <main id="main" className="flex-1">
        <header className="border-b border-line">
          <div className="container-wide py-8">
            <p className="text-xs uppercase tracking-widest text-accent-muted font-semibold">
              Paper trading · Simulation
            </p>
            <h1 className="text-2xl md:text-3xl font-semibold tracking-tight mt-1">
              Paper desk &amp; mirror accounts
            </h1>
            <p className="mt-2 text-ink-muted text-sm max-w-2xl">
              Place fake-money paper orders on your desk and watch them mirror into every investor
              who has opened a paper account against your strategy. No real money moves; this
              illustrates the post-license managed-SMA mechanic end-to-end.
            </p>
          </div>
        </header>

        {hasNothing && (
          <section>
            <div className="container-wide py-8">
              <Card>
                <CardHeader>
                  <CardTitle>Nothing here yet</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-sm text-ink-muted">
                  <p>
                    Create a trader profile to run a paper desk, or open a paper mirror from any
                    trader&apos;s profile to follow their paper orders.
                  </p>
                  <div className="flex flex-wrap gap-3">
                    <Button asChild size="sm">
                      <Link href="/dashboard/trader/onboarding">Create trader profile</Link>
                    </Button>
                    <Button asChild size="sm" variant="outline">
                      <Link href="/marketplace">Browse marketplace</Link>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </div>
          </section>
        )}

        {/* Trader desk */}
        {traderProfile && (
          <section>
            <div className="container-wide py-8 space-y-6">
              <div className="flex items-end justify-between gap-3 flex-wrap">
                <div>
                  <h2 className="display text-2xl font-bold tracking-tight text-ink">
                    Your paper desk · {traderProfile.displayName}
                  </h2>
                  <p className="text-sm text-ink-muted mt-1">
                    {subscriberCount === 0
                      ? 'No investors mirroring your paper desk yet.'
                      : `${subscriberCount} investor${subscriberCount === 1 ? '' : 's'} mirroring · ${fmtUsd(subscriberAllocation)} combined paper allocation.`}
                  </p>
                </div>
                <Link href={`/t/${traderProfile.publicSlug}`} className="text-sm text-accent-muted hover:underline">
                  Public profile →
                </Link>
              </div>

              <Card>
                <CardHeader>
                  <CardTitle>Place a paper order</CardTitle>
                  <p className="text-sm text-ink-muted">
                    Fills at a simulated mark and scales into every active mirror. Your first order
                    opens the desk at a $100K paper balance.
                  </p>
                </CardHeader>
                <CardContent>
                  <PaperOrderForm />
                </CardContent>
              </Card>

              {deskSnapshot ? (
                <div className="space-y-6">
                  <PaperSnapshotStats snapshot={deskSnapshot} />
                  {deskCurve.length > 0 && (
                    <Card>
                      <CardHeader>
                        <CardTitle>Desk equity curve</CardTitle>
                        <p className="text-sm text-ink-muted">
                          Desk equity after each fill. The dashed line is the{' '}
                          {fmtUsd(deskStartingEquity)} paper starting balance.
                        </p>
                      </CardHeader>
                      <CardContent>
                        <PaperEquityChart points={deskCurve} baseline={deskStartingEquity} />
                      </CardContent>
                    </Card>
                  )}
                  <div>
                    <h3 className="text-lg font-semibold tracking-tight mb-3">Desk positions</h3>
                    <PaperPositionsTable snapshot={deskSnapshot} />
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold tracking-tight mb-3">Desk fills</h3>
                    <PaperFillsTable fills={deskFillsDisplay} />
                  </div>
                </div>
              ) : (
                <p className="text-sm text-ink-muted">
                  No fills yet. Place an order above to open your desk.
                </p>
              )}
            </div>
          </section>
        )}

        {/* Investor mirror accounts */}
        {investorAccounts.length > 0 && (
          <section className="border-t border-line">
            <div className="container-wide py-8">
              <h2 className="display text-2xl font-bold tracking-tight text-ink">Your paper mirror accounts</h2>
              <p className="text-sm text-ink-muted mt-1">
                Fake-money accounts that mirror each trader&apos;s paper-desk orders, scaled to your
                allocation.
              </p>
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                {investorCards.map(({ acc, snap }) => (
                  <Link
                    key={acc.id}
                    href={`/dashboard/paper/${acc.trader.publicSlug}` as `/dashboard/paper/${string}`}
                    className="block group"
                  >
                    <Card className="h-full transition-shadow group-hover:shadow-md">
                      <div className="p-5">
                        <div className="flex items-start justify-between gap-3 mb-2">
                          <div>
                            <h3 className="font-semibold text-lg leading-tight">
                              {acc.trader.displayName}
                            </h3>
                            <p className="text-xs text-ink-subtle uppercase tracking-wider mt-1">
                              /t/{acc.trader.publicSlug}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="text-xs uppercase tracking-wider text-ink-subtle">
                              Allocation
                            </p>
                            <p className="mt-0.5 font-semibold nums">
                              {fmtUsd(Number(acc.startingEquityUsd))}
                            </p>
                          </div>
                        </div>
                        <div className="grid grid-cols-3 gap-3 mt-4 pt-3 border-t border-ink/5 text-xs">
                          <Metric label="Equity" value={fmtUsd(snap.equity, 0)} />
                          <Metric
                            label="Total return"
                            value={fmtPct(snap.totalReturn)}
                            positive={snap.totalReturn >= 0}
                          />
                          <Metric label="Fills" value={snap.fillCount.toLocaleString()} />
                        </div>
                        <p className="mt-4 text-xs text-accent-muted group-hover:underline">
                          Open paper account →
                        </p>
                      </div>
                    </Card>
                  </Link>
                ))}
              </div>
            </div>
          </section>
        )}
      </main>
      <SiteFooter />
    </>
  );
}

function Metric({ label, value, positive }: { label: string; value: string; positive?: boolean }) {
  const cls = positive === undefined ? 'text-ink' : positive ? 'text-success' : 'text-danger';
  return (
    <div>
      <p className="uppercase tracking-wider text-ink-subtle">{label}</p>
      <p className={`mt-0.5 nums font-semibold ${cls}`}>{value}</p>
    </div>
  );
}
