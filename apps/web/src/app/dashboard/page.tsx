import type { Metadata } from 'next';
import Link from 'next/link';
import { requireSession } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { fmtPct, fmtPctUnsigned, fmtRatio, fmtUsd } from '@/lib/utils';

export const metadata: Metadata = {
  title: 'Dashboard',
  robots: { index: false },
};

export default async function DashboardPage() {
  const { user } = await requireSession();

  // Both roles can have *either* a trader or investor profile (or both). The
  // dashboard branches on whichever profiles exist + the primary role.
  const [traderProfile, investorProfile, allocationIntents] = await Promise.all([
    prisma.traderProfile.findUnique({
      where: { userId: user.id },
      include: { performanceSnapshots: { orderBy: { asOf: 'desc' }, take: 1 } },
    }),
    prisma.investorProfile.findUnique({ where: { userId: user.id } }),
    prisma.allocationIntent.findMany({
      where: { investor: { userId: user.id } },
      include: { trader: true },
      orderBy: { updatedAt: 'desc' },
    }),
  ]);

  const activeSubscriptions = allocationIntents.filter((ai) => ai.status === 'active');

  return (
    <>
      <SiteHeader />
      <main className="flex-1">
        <header className="border-b border-ink/10">
          <div className="container-wide py-8">
            <p className="text-xs uppercase tracking-widest text-ink-subtle font-semibold">
              Dashboard
            </p>
            <h1 className="text-2xl md:text-3xl font-semibold tracking-tight mt-1">
              Welcome, {user.email}
            </h1>
            <p className="mt-2 text-ink-muted text-sm">
              Primary role: <strong className="text-ink">{user.role}</strong>. You can
              maintain both a trader and an investor profile from this account.
            </p>
          </div>
        </header>

        <section>
          <div className="container-wide py-8 grid gap-6 md:grid-cols-2">
            {/* Trader side */}
            <Card>
              <CardHeader>
                <CardTitle>Trader profile</CardTitle>
                <p className="text-sm text-ink-muted">
                  {traderProfile
                    ? 'Manage your public profile and verified history.'
                    : 'You don\'t have a trader profile yet. Create one to start being discoverable.'}
                </p>
              </CardHeader>
              <CardContent>
                {traderProfile ? (
                  <TraderSummary
                    name={traderProfile.displayName}
                    slug={traderProfile.publicSlug}
                    status={traderProfile.status}
                    metrics={traderProfile.performanceSnapshots[0]}
                  />
                ) : (
                  <div className="space-y-3">
                    <p className="text-sm text-ink-muted">
                      Tim will hash and chain your trades; your profile becomes shareable as
                      soon as you publish.
                    </p>
                    <Button asChild size="sm">
                      <Link href="/dashboard/trader/onboarding">Create trader profile</Link>
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Investor side */}
            <Card>
              <CardHeader>
                <CardTitle>Investor profile</CardTitle>
                <p className="text-sm text-ink-muted">
                  {investorProfile
                    ? `Accredited status: ${investorProfile.accreditedStatus}`
                    : 'No investor profile yet. Create one to express interest in traders.'}
                </p>
              </CardHeader>
              <CardContent>
                {investorProfile ? (
                  <div className="space-y-2 text-sm">
                    <div>
                      Display name:{' '}
                      <span className="font-medium">{investorProfile.displayName}</span>
                    </div>
                    <div className="text-ink-muted">
                      Browse the{' '}
                      <Link href="/marketplace" className="text-accent hover:underline">
                        marketplace
                      </Link>{' '}
                      to express interest in any verified trader, then subscribe to mirror.
                    </div>
                    {activeSubscriptions.length > 0 && (
                      <div className="pt-2 mt-2 border-t border-ink/5 flex items-center justify-between gap-2">
                        <span className="text-ink-muted">
                          {activeSubscriptions.length} active mirror
                          {activeSubscriptions.length === 1 ? '' : 's'}
                        </span>
                        <Button asChild variant="outline" size="sm">
                          <Link href="/dashboard/mirror">Open mirror dashboard →</Link>
                        </Button>
                      </div>
                    )}
                  </div>
                ) : (
                  <Button asChild size="sm">
                    <Link href="/dashboard/investor/onboarding">Create investor profile</Link>
                  </Button>
                )}
              </CardContent>
            </Card>
          </div>
        </section>

        {/* Allocation intents (investor-side) */}
        {investorProfile && (
          <section className="border-t border-ink/10">
            <div className="container-wide py-8">
              <h2 className="text-xl font-semibold tracking-tight">Your allocation intents</h2>
              <p className="text-sm text-ink-muted mt-1">
                Non-binding expressions of interest. We&apos;ll contact you when the
                allocation can actually be opened (post-license).
              </p>
              {allocationIntents.length === 0 ? (
                <p className="text-sm text-ink-muted mt-6">
                  None yet.{' '}
                  <Link href="/marketplace" className="text-accent hover:underline">
                    Browse the marketplace
                  </Link>{' '}
                  to add one.
                </p>
              ) : (
                <div className="mt-4 overflow-hidden rounded-lg border border-ink/10">
                  <table className="w-full text-sm">
                    <thead className="bg-canvas-alt text-xs uppercase text-ink-subtle">
                      <tr>
                        <th className="text-left p-3">Trader</th>
                        <th className="text-right p-3">Amount</th>
                        <th className="text-left p-3">Status</th>
                        <th className="text-left p-3">Updated</th>
                      </tr>
                    </thead>
                    <tbody>
                      {allocationIntents.map((ai) => (
                        <tr key={ai.id} className="border-t border-ink/5">
                          <td className="p-3">
                            <Link
                              href={`/t/${ai.trader.publicSlug}`}
                              className="hover:underline"
                            >
                              {ai.trader.displayName}
                            </Link>
                          </td>
                          <td className="p-3 text-right nums">
                            {fmtUsd(Number(ai.amountUsd))}
                          </td>
                          <td className="p-3 text-ink-muted">{ai.status}</td>
                          <td className="p-3 text-ink-subtle nums text-xs">
                            {new Date(ai.updatedAt).toLocaleDateString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>
        )}
      </main>
      <SiteFooter />
    </>
  );
}

function TraderSummary({
  name,
  slug,
  status,
  metrics,
}: {
  name: string;
  slug: string;
  status: string;
  metrics: {
    totalReturn: unknown;
    sharpe: unknown;
    maxDrawdown: unknown;
    tradeCount: number;
  } | undefined;
}) {
  return (
    <div className="space-y-3 text-sm">
      <div className="flex items-center justify-between">
        <div>
          <p className="font-medium">{name}</p>
          <p className="text-xs text-ink-subtle uppercase tracking-wider mt-0.5">{status}</p>
        </div>
        <Button asChild variant="outline" size="sm">
          <Link href={`/t/${slug}`}>View public profile</Link>
        </Button>
      </div>
      {metrics && (
        <div className="grid grid-cols-3 gap-2 text-xs nums border-t border-ink/5 pt-3">
          <div>
            <p className="text-ink-subtle uppercase tracking-wider">Return</p>
            <p className="font-semibold">{fmtPct(Number(metrics.totalReturn ?? 0))}</p>
          </div>
          <div>
            <p className="text-ink-subtle uppercase tracking-wider">Sharpe</p>
            <p className="font-semibold">{fmtRatio(Number(metrics.sharpe ?? 0))}</p>
          </div>
          <div>
            <p className="text-ink-subtle uppercase tracking-wider">Max DD</p>
            <p className="font-semibold text-danger">
              {fmtPctUnsigned(Number(metrics.maxDrawdown ?? 0), 1)}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
