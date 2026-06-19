import type { Metadata } from 'next';
import Link from 'next/link';
import { requireSession } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { PaperSimBanner } from '@/components/paper-sim-banner';
import { PaperOrderForm } from '@/components/paper-order-form';
import { PaperOpenOrders, type OpenOrder } from '@/components/paper-open-orders';
import {
  PaperFillsTable,
  PaperPositionsTable,
  PaperSnapshotStats,
  type PaperFillDisplay,
} from '@/components/paper-account-view';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { PaperEquityChart } from '@/components/paper-equity-chart';
import { getPaperEquityCurve, getPaperQuotes } from '@/lib/engine';
import {
  derivePaperAccount,
  derivePaperEquityCurve,
  type LedgerFill,
  type PaperSnapshot,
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

/**
 * Live marks (symbol -> price) for real-time unrealized PnL, plus whether the
 * US market is open. Best-effort: if the engine / market data is unavailable
 * (e.g. credentials unset) we return no marks and `marketOpen: null`, and the
 * derive falls back to last-fill prices. SPY is queried only to read the clock
 * when the desk holds nothing.
 */
async function fetchMarketData(
  symbols: string[],
): Promise<{ marks: Record<string, number>; marketOpen: boolean | null }> {
  const uniq = Array.from(new Set(symbols));
  const query = uniq.length > 0 ? uniq : ['SPY'];
  try {
    const q = await getPaperQuotes(query);
    const marks: Record<string, number> = {};
    for (const [sym, quote] of Object.entries(q.quotes)) marks[sym] = Number(quote.price);
    return { marks, marketOpen: q.market_open };
  } catch {
    return { marks: {}, marketOpen: null };
  }
}

/**
 * Dynamic, evenly-spaced equity curve from the engine (Alpaca/mock bars). Falls
 * back to the per-fill stepped curve if the engine / market data is unavailable.
 */
async function buildCurve(
  startingEquity: number,
  fills: FillRow[],
): Promise<{ at: string; equity: number }[]> {
  if (fills.length === 0) return [];
  try {
    const r = await getPaperEquityCurve({
      startingEquity,
      fills: fills.map((f) => ({
        symbol: f.symbol,
        side: f.side,
        qty: Number(f.qty),
        price: Number(f.price),
        filledAt: f.filledAt.toISOString(),
      })),
    });
    if (r.points.length > 0) return r.points;
  } catch {
    // engine / market data unavailable - fall back to the per-fill curve below
  }
  return derivePaperEquityCurve(startingEquity, fills.map(toTimed));
}

export default async function PaperDashboardPage() {
  const { user } = await requireSession();

  const traderProfile = await prisma.traderProfile.findUnique({ where: { userId: user.id } });

  // Trader desk (if the user runs one).
  let deskFills: FillRow[] = [];
  let deskStartingEquity = 100000;
  let subscriberCount = 0;
  let subscriberAllocation = 0;
  let openOrders: OpenOrder[] = [];
  let hasDesk = false;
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
      hasDesk = true;
      deskStartingEquity = Number(desk.startingEquityUsd);
      const [fills, pending] = await Promise.all([
        prisma.paperFill.findMany({
          where: { accountId: desk.id },
          orderBy: [{ filledAt: 'asc' }, { createdAt: 'asc' }],
        }),
        prisma.paperOrder.findMany({
          where: { accountId: desk.id, status: 'pending' },
          orderBy: { createdAt: 'desc' },
        }),
      ]);
      deskFills = fills;
      openOrders = pending.map((o) => ({
        id: o.id,
        symbol: o.symbol,
        side: o.side,
        qty: Number(o.qty),
        limitPrice: o.limitPrice != null ? Number(o.limitPrice) : null,
        createdAt: o.createdAt.toISOString(),
      }));
    }
  }

  // Investor mirror accounts (the user's paper subscriptions).
  const investorAccounts = await prisma.paperAccount.findMany({
    where: { userId: user.id, kind: 'investor' },
    include: { trader: { select: { displayName: true, publicSlug: true } } },
    orderBy: { createdAt: 'desc' },
  });
  const investorRaw = await Promise.all(
    investorAccounts.map(async (acc) => ({
      acc,
      fills: (await prisma.paperFill.findMany({
        where: { accountId: acc.id },
        orderBy: [{ filledAt: 'asc' }, { createdAt: 'asc' }],
      })) as FillRow[],
    })),
  );

  // One live-quote fetch for every symbol on screen, then mark every account.
  const allSymbols = [
    ...deskFills.map((f) => f.symbol),
    ...investorRaw.flatMap(({ fills }) => fills.map((f) => f.symbol)),
  ];
  const { marks, marketOpen } = await fetchMarketData(allSymbols);

  let deskSnapshot: PaperSnapshot | null = null;
  let deskCurve: { at: string; equity: number }[] = [];
  let deskFillsDisplay: PaperFillDisplay[] = [];
  if (hasDesk) {
    deskSnapshot = derivePaperAccount(deskStartingEquity, deskFills.map(toLedger), marks);
    deskCurve = await buildCurve(deskStartingEquity, deskFills);
    deskFillsDisplay = deskFills.map(toDisplay).reverse();
  }

  const investorCards = investorRaw.map(({ acc, fills }) => ({
    acc,
    snap: derivePaperAccount(Number(acc.startingEquityUsd), fills.map(toLedger), marks),
  }));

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
              Place fake-money market and limit orders on your desk - priced from live Alpaca market data
              market data (or a deterministic mock) - and watch them mirror into every investor who
              has opened a paper account against your strategy. No real money moves; this
              illustrates the managed-SMA mechanic end-to-end.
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
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <CardTitle>Place a paper order</CardTitle>
                    <MarketStatusBadge open={marketOpen} />
                  </div>
                  <p className="text-sm text-ink-muted">
                    Market orders fill at the live quote plus slippage; limit orders rest until the
                    market crosses. Each fill scales into every active mirror. Your first order opens
                    the desk at a $100K paper balance.
                  </p>
                  {marketOpen === false && (
                    <p className="text-sm text-danger mt-1">
                      US market is closed - market orders won&apos;t fill right now. Place a limit
                      order to rest until it opens.
                    </p>
                  )}
                </CardHeader>
                <CardContent>
                  <PaperOrderForm />
                </CardContent>
              </Card>

              {openOrders.length > 0 && (
                <div>
                  <h3 className="text-lg font-semibold tracking-tight mb-3">Resting limit orders</h3>
                  <PaperOpenOrders orders={openOrders} />
                </div>
              )}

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
                allocation. Marked at live quotes.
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

function MarketStatusBadge({ open }: { open: boolean | null }) {
  if (open === null) return null; // unknown (market data unavailable)
  return (
    <span
      className={
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ' +
        (open ? 'bg-success/10 text-success' : 'bg-danger/10 text-danger')
      }
    >
      <span className={'h-1.5 w-1.5 rounded-full ' + (open ? 'bg-success' : 'bg-danger')} />
      {open ? 'Market open' : 'Market closed'}
    </span>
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
