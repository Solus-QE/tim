import type { Metadata } from 'next';
import Link from 'next/link';
import { requireSession } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { fmtUsd } from '@/lib/utils';

export const metadata: Metadata = {
  title: 'Mirror dashboard',
  robots: { index: false },
};

export default async function MirrorListPage() {
  const { user } = await requireSession();

  const investor = await prisma.investorProfile.findUnique({ where: { userId: user.id } });
  if (!investor) {
    return (
      <>
        <SiteHeader />
        <main id="main" className="flex-1">
          <div className="container-narrow py-16">
            <h1 className="text-3xl font-semibold tracking-tight">Mirror dashboard</h1>
            <p className="mt-3 text-ink-muted">
              Set up your investor profile first to start subscribing to traders.
            </p>
            <div className="mt-6">
              <Button asChild>
                <Link href="/dashboard/investor/onboarding">Set up investor profile</Link>
              </Button>
            </div>
          </div>
        </main>
        <SiteFooter />
      </>
    );
  }

  const subscriptions = await prisma.allocationIntent.findMany({
    where: { investorId: investor.id, status: 'active' },
    include: {
      trader: {
        include: {
          performanceSnapshots: { orderBy: { asOf: 'desc' }, take: 1 },
        },
      },
    },
    orderBy: { updatedAt: 'desc' },
  });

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
              {subscriptions.length === 0
                ? 'No simulated mirrors yet'
                : `${subscriptions.length} simulated mirror${subscriptions.length === 1 ? '' : 's'}`}
            </h1>
            <p className="mt-2 text-ink-muted text-sm max-w-2xl">
              Each card projects what your account <em>would have done</em> if it had
              mirrored that trader&apos;s verified history at your declared allocation.
              Pre-license, no money moves; these are simulation outputs, not real returns.
            </p>
          </div>
        </header>
        <section>
          <div className="container-wide py-8">
            {subscriptions.length === 0 ? (
              <Card>
                <CardHeader>
                  <CardTitle>Start by browsing the marketplace</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-ink-muted">
                    Find a trader, express interest, and click Subscribe to activate a
                    mirror.
                  </p>
                  <div className="mt-4">
                    <Button asChild>
                      <Link href="/marketplace">Open marketplace</Link>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {subscriptions.map((s) => {
                  const totalReturn = s.trader.performanceSnapshots[0]?.totalReturn
                    ? Number(s.trader.performanceSnapshots[0].totalReturn)
                    : 0;
                  const projectedEquity = Number(s.amountUsd) * (1 + totalReturn);
                  const projectedPnl = projectedEquity - Number(s.amountUsd);
                  return (
                    <Link key={s.id} href={`/dashboard/mirror/${s.trader.publicSlug}` as `/dashboard/mirror/${string}`} className="block group">
                      <Card className="h-full transition-shadow group-hover:shadow-md">
                        <div className="p-5">
                          <div className="flex items-start justify-between gap-3 mb-2">
                            <div>
                              <h3 className="font-semibold text-lg leading-tight">
                                {s.trader.displayName}
                              </h3>
                              <p className="text-xs text-ink-subtle uppercase tracking-wider mt-1">
                                /t/{s.trader.publicSlug}
                              </p>
                            </div>
                            <div className="text-right">
                              <p className="text-xs uppercase tracking-wider text-ink-subtle">
                                Allocation
                              </p>
                              <p className="mt-0.5 font-semibold nums">
                                {fmtUsd(Number(s.amountUsd))}
                              </p>
                            </div>
                          </div>
                          <div className="grid grid-cols-3 gap-3 mt-4 pt-3 border-t border-ink/5 text-xs">
                            <Metric label="Projected return" value={`${(totalReturn * 100).toFixed(2)}%`} positive={totalReturn >= 0} />
                            <Metric label="Projected PnL" value={fmtUsd(projectedPnl)} positive={projectedPnl >= 0} />
                            <Metric label="Projected equity" value={fmtUsd(projectedEquity)} />
                          </div>
                          <p className="mt-4 text-xs text-accent-muted group-hover:underline">
                            Open mirror →
                          </p>
                        </div>
                      </Card>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </section>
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
