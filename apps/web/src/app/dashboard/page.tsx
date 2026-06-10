import type { Metadata } from 'next';
import Link from 'next/link';
import { requireSession } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ResilienceOptOutToggle } from '@/components/resilience-opt-out-toggle';
import { SubmitReviewButton } from '@/components/submit-review-button';
import { fmtPct, fmtPctUnsigned, fmtRatio, fmtUsd } from '@/lib/utils';

export const metadata: Metadata = {
  title: 'Dashboard',
  robots: { index: false },
};

export default async function DashboardPage() {
  const { user } = await requireSession();

  // Both roles can have *either* a trader or investor profile (or both). The
  // dashboard branches on whichever profiles exist + the primary role.
  const [traderProfile, investorProfile, allocationIntents, watchlist] = await Promise.all([
    prisma.traderProfile.findUnique({
      where: { userId: user.id },
      include: { performanceSnapshots: { orderBy: { asOf: 'desc' }, take: 1 } },
    }),
    prisma.investorProfile.findUnique({ where: { userId: user.id } }),
    prisma.allocationIntent.findMany({
      where: { investor: { userId: user.id } },
      include: {
        trader: true,
        letterOfIntent: { select: { id: true, signedAt: true } },
      },
      orderBy: { updatedAt: 'desc' },
    }),
    prisma.watchlistItem.findMany({
      where: { investor: { userId: user.id } },
      include: {
        trader: {
          include: { performanceSnapshots: { orderBy: { asOf: 'desc' }, take: 1 } },
        },
      },
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  const activeSubscriptions = allocationIntents.filter((ai) => ai.status === 'active');
  const investorLois = allocationIntents.filter(
    (ai) => ai.status === 'loi_requested' || ai.status === 'loi_signed',
  );

  // Trader side: every investor who has expressed interest in this trader's
  // strategy. Anonymized by displayName (their email is never shown).
  const incomingIntents = traderProfile
    ? await prisma.allocationIntent.findMany({
        where: {
          traderId: traderProfile.id,
          status: { in: ['interest', 'loi_requested', 'loi_signed', 'active'] },
        },
        include: {
          investor: { select: { displayName: true, accreditedStatus: true } },
          letterOfIntent: { select: { id: true, signedAt: true } },
        },
        orderBy: { updatedAt: 'desc' },
        take: 100,
      })
    : [];

  const incomingTotal = incomingIntents.reduce((sum, ai) => sum + Number(ai.amountUsd), 0);
  const incomingByStatus = incomingIntents.reduce<Record<string, number>>((acc, ai) => {
    acc[ai.status] = (acc[ai.status] ?? 0) + 1;
    return acc;
  }, {});

  return (
    <>
      <SiteHeader />
      <main id="main" className="flex-1">
        <header className="border-b border-line">
          <div className="container-wide pt-14 pb-10 md:pt-16 md:pb-12">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h1 className="display text-3xl md:text-4xl leading-[1.05] text-ink">
                  Welcome back.
                </h1>
                <p className="mt-4 text-ink-muted text-sm">
                  <span className="nums text-ink-muted">{user.email}</span>
                  <span className="text-ink-subtle mx-2">·</span>
                  Primary role:{' '}
                  <span className="text-ink font-medium capitalize">{user.role}</span>
                  <span className="text-ink-subtle mx-2">·</span>
                  Both trader and investor profiles can live on this account.
                </p>
              </div>
              <Button asChild variant="outline" size="sm">
                <Link href="/dashboard/security">Account security</Link>
              </Button>
            </div>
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
                    optOut={traderProfile.adversarialOptOut}
                  />
                ) : (
                  <div className="space-y-3">
                    <p className="text-sm text-ink-muted">
                      Create a trader profile to open your simulated paper desk and start placing
                      paper orders from Sisul.
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <Button asChild size="sm">
                        <Link href="/dashboard/trader/onboarding">Create trader profile</Link>
                      </Button>
                      <Button asChild variant="outline" size="sm">
                        <Link href="/dashboard/paper">Open paper trading</Link>
                      </Button>
                    </div>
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
                      <Link href="/marketplace" className="text-accent-muted hover:underline">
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
                    <div className="pt-2 mt-2 border-t border-ink/5 text-ink-muted">
                      Or follow a trader&apos;s live paper orders in a{' '}
                      <Link href="/dashboard/paper" className="text-accent-muted hover:underline">
                        paper mirror account
                      </Link>
                      .
                    </div>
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
          <section className="border-t border-line">
            <div className="container-wide py-8">
              <h2 className="display text-2xl font-bold tracking-tight text-ink">Your allocation intents</h2>
              <p className="text-sm text-ink-muted mt-1">
                Non-binding expressions of interest. We&apos;ll contact you when the
                allocation can actually be opened (post-license).
              </p>
              {allocationIntents.length === 0 ? (
                <p className="text-sm text-ink-muted mt-6">
                  None yet.{' '}
                  <Link href="/marketplace" className="text-accent-muted hover:underline">
                    Browse the marketplace
                  </Link>{' '}
                  to add one.
                </p>
              ) : (
                <div className="mt-4 overflow-hidden rounded-xl border border-line shadow-soft">
                  <table className="w-full text-sm">
                    <thead className="bg-canvas-alt text-xs uppercase text-ink-subtle">
                      <tr>
                        <th className="text-left p-3">Trader</th>
                        <th className="text-right p-3">Amount</th>
                        <th className="text-left p-3">Status</th>
                        <th className="text-left p-3">LOI</th>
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
                          <td className="p-3 text-xs">
                            {ai.letterOfIntent ? (
                              <Link
                                href={`/loi/${ai.letterOfIntent.id}` as `/loi/${string}`}
                                className="text-accent-muted hover:underline"
                              >
                                {ai.letterOfIntent.signedAt ? 'Signed ✓' : 'Sign →'}
                              </Link>
                            ) : (
                              <span className="text-ink-subtle">-</span>
                            )}
                          </td>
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

        {/* Watchlist (investor-side). Rendered even when empty so the
            feature is discoverable from the dashboard, not only via the
            star on trader profiles. */}
        {investorProfile && (
          <section className="border-t border-line">
            <div className="container-wide py-8">
              <h2 className="display text-2xl font-bold tracking-tight text-ink">Watchlist</h2>
              <p className="text-sm text-ink-muted mt-1">
                Traders you&apos;ve starred. Lower-commitment than an allocation intent;
                useful for tracking strategies before deciding on an amount.
              </p>
              {watchlist.length === 0 && (
                <p className="mt-4 text-sm text-ink-muted">
                  Nothing starred yet. Hit the star on any{' '}
                  <Link href="/marketplace" className="text-accent-muted hover:underline">
                    trader profile
                  </Link>{' '}
                  to track it here.
                </p>
              )}
              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {watchlist.map((w) => {
                  const snap = w.trader.performanceSnapshots[0];
                  const ret = snap ? Number(snap.totalReturn ?? 0) : 0;
                  return (
                    <Link
                      key={w.id}
                      href={`/t/${w.trader.publicSlug}`}
                      className="block rounded-xl border border-line bg-canvas-card p-4 shadow-soft transition-all hover:-translate-y-0.5 hover:shadow-soft-lg"
                    >
                      <div className="flex items-baseline justify-between gap-3">
                        <p className="font-medium truncate">{w.trader.displayName}</p>
                        <span
                          className={
                            'nums text-sm font-medium shrink-0 ' +
                            (ret >= 0 ? 'text-success' : 'text-danger')
                          }
                        >
                          {fmtPct(snap?.totalReturn ? Number(snap.totalReturn) : null)}
                        </span>
                      </div>
                      <p className="text-xs text-ink-subtle mt-1 nums">
                        Sharpe {fmtRatio(snap?.sharpe ? Number(snap.sharpe) : null)} ·
                        DD {fmtPctUnsigned(snap?.maxDrawdown ? Number(snap.maxDrawdown) : null, 1)}
                      </p>
                    </Link>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {/* Letters of Intent in flight (investor-side, prominent) */}
        {investorProfile && investorLois.length > 0 && (
          <section className="border-t border-line bg-canvas-alt">
            <div className="container-wide py-8">
              <h2 className="display text-2xl font-bold tracking-tight text-ink">Letters of Intent</h2>
              <p className="text-sm text-ink-muted mt-1">
                Non-binding declarations of intent to allocate. This is a pre-license sandbox flow;
                production replaces it with DocuSign envelopes that satisfy the E-SIGN Act.
              </p>
              <div className="mt-4 grid gap-3 md:grid-cols-2">
                {investorLois.map((ai) => (
                  <div
                    key={ai.id}
                    className="rounded-xl border border-line bg-canvas-card p-4 shadow-soft flex items-start justify-between gap-3"
                  >
                    <div className="flex-1 min-w-0">
                      <p className="font-medium truncate">{ai.trader.displayName}</p>
                      <p className="text-xs text-ink-subtle mt-0.5 nums">
                        {fmtUsd(Number(ai.amountUsd))} ·{' '}
                        {ai.status === 'loi_signed'
                          ? `Signed ${ai.letterOfIntent?.signedAt ? new Date(ai.letterOfIntent.signedAt).toLocaleDateString() : ''}`
                          : 'Awaiting your signature'}
                      </p>
                    </div>
                    {ai.letterOfIntent && (
                      <Button asChild size="sm" variant={ai.status === 'loi_signed' ? 'outline' : 'primary'}>
                        <Link href={`/loi/${ai.letterOfIntent.id}` as `/loi/${string}`}>
                          {ai.status === 'loi_signed' ? 'View' : 'Sign →'}
                        </Link>
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* Incoming investor interest (trader-side) */}
        {traderProfile && (
          <section className="border-t border-line">
            <div className="container-wide py-8">
              <div className="flex items-end justify-between gap-3 flex-wrap">
                <div>
                  <h2 className="display text-2xl font-bold tracking-tight text-ink">Investor interest</h2>
                  <p className="text-sm text-ink-muted mt-1">
                    Accredited investors who have expressed non-binding interest in your
                    strategy. Pre-license, none of this moves money.
                  </p>
                </div>
                {traderProfile.status !== 'verified' && (
                  <p className="text-xs text-ink-subtle">
                    Your profile is{' '}
                    <strong className="text-ink uppercase">{traderProfile.status}</strong>.
                    Investors discover you only after admin verification.
                  </p>
                )}
              </div>

              {incomingIntents.length === 0 ? (
                <p className="text-sm text-ink-muted mt-6">
                  No interest yet. Once verified, you&apos;ll appear in the marketplace and
                  this list will populate.
                </p>
              ) : (
                <>
                  <div className="mt-4 grid gap-3 md:grid-cols-4 text-sm">
                    <Stat label="Investors" value={incomingIntents.length.toLocaleString()} />
                    <Stat label="Combined interest" value={fmtUsd(incomingTotal)} />
                    <Stat
                      label="Signed LOIs"
                      value={(incomingByStatus.loi_signed ?? 0).toLocaleString()}
                      strong
                    />
                    <Stat
                      label="Active mirrors"
                      value={(incomingByStatus.active ?? 0).toLocaleString()}
                      strong
                    />
                  </div>
                  <div className="mt-6 overflow-hidden rounded-xl border border-line shadow-soft">
                    <table className="w-full text-sm">
                      <thead className="bg-canvas-alt text-xs uppercase text-ink-subtle">
                        <tr>
                          <th className="text-left p-3">Investor</th>
                          <th className="text-right p-3">Amount</th>
                          <th className="text-left p-3">Accredited</th>
                          <th className="text-left p-3">Status</th>
                          <th className="text-left p-3">Updated</th>
                        </tr>
                      </thead>
                      <tbody>
                        {incomingIntents.map((ai) => (
                          <tr key={ai.id} className="border-t border-ink/5">
                            <td className="p-3 font-medium">{ai.investor.displayName}</td>
                            <td className="p-3 text-right nums">
                              {fmtUsd(Number(ai.amountUsd))}
                            </td>
                            <td className="p-3 text-ink-muted text-xs uppercase tracking-wider">
                              {ai.investor.accreditedStatus}
                            </td>
                            <td className="p-3 text-xs">
                              <span
                                className={
                                  'rounded-xl px-2 py-0.5 ' +
                                  (ai.status === 'loi_signed'
                                    ? 'bg-success/10 text-success font-medium'
                                    : ai.status === 'active'
                                      ? 'bg-accent/10 text-accent-muted font-medium'
                                      : 'bg-canvas-alt text-ink-muted')
                                }
                              >
                                {ai.status}
                              </span>
                            </td>
                            <td className="p-3 text-ink-subtle nums text-xs">
                              {new Date(ai.updatedAt).toLocaleDateString()}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          </section>
        )}
      </main>
      <SiteFooter />
    </>
  );
}

function Stat({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="rounded-xl border border-line bg-canvas-card p-4 shadow-soft">
      <p className="text-xs uppercase tracking-wider text-ink-subtle">{label}</p>
      <p className={`mt-1 ${strong ? 'text-2xl' : 'text-xl'} font-semibold nums`}>{value}</p>
    </div>
  );
}

function TraderSummary({
  name,
  slug,
  status,
  metrics,
  optOut,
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
  optOut: boolean;
}) {
  return (
    <div className="space-y-3 text-sm">
      <div className="flex items-center justify-between">
        <div>
          <p className="font-medium">{name}</p>
          <p className="text-xs text-ink-subtle uppercase tracking-wider mt-0.5">{status}</p>
        </div>
        <div className="flex gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href="/dashboard/paper">Paper trading</Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href={`/t/${slug}`}>View public profile</Link>
          </Button>
        </div>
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
      <p className="text-xs text-ink-muted">
        Use the paper trading dashboard to place simulated orders that mirror into investor
        paper accounts.
      </p>
      {(status === 'draft' || status === 'rejected') && <SubmitReviewButton status={status} />}
      {status === 'pending_verification' && (
        <p className="rounded-xl border border-line bg-canvas-alt p-3 text-xs text-ink-muted">
          Submitted for verification. An admin will review your profile; you appear in the
          marketplace once approved.
        </p>
      )}
      <ResilienceOptOutToggle initialOptOut={optOut} />
    </div>
  );
}
