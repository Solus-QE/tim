import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdmin } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { AdminNav } from '@/components/admin-nav';
import { AdminDeleteUserButton } from '@/components/admin-delete-user-button';
import { isLikelyCuid } from '@/lib/route-guards';
import { fmtUsd } from '@/lib/utils';

export const metadata: Metadata = {
  title: 'Admin · Investor detail',
  robots: { index: false },
};

type Params = { id: string };

export default async function AdminInvestorDetailPage({
  params,
}: {
  params: Promise<Params>;
}) {
  const session = await requireAdmin();
  const { id } = await params;

  if (!isLikelyCuid(id)) notFound();

  const investor = await prisma.investorProfile.findUnique({
    where: { id },
    include: {
      user: { select: { id: true, email: true, createdAt: true, role: true } },
      allocationIntents: {
        include: {
          trader: { select: { displayName: true, publicSlug: true, status: true } },
          letterOfIntent: { select: { id: true, signedAt: true } },
        },
        orderBy: { updatedAt: 'desc' },
      },
      watchlistItems: {
        include: { trader: { select: { displayName: true, publicSlug: true } } },
        orderBy: { createdAt: 'desc' },
        take: 50,
      },
    },
  });
  if (!investor) notFound();

  const accountAgeDays = Math.floor(
    (Date.now() - new Date(investor.user.createdAt).getTime()) / 86_400_000,
  );

  const activeIntents = investor.allocationIntents.filter((ai) =>
    ['interest', 'loi_requested', 'loi_signed', 'active'].includes(ai.status),
  );
  const totalInterest = activeIntents.reduce(
    (sum, ai) => sum + Number(ai.amountUsd),
    0,
  );
  const signedLoiCount = investor.allocationIntents.filter(
    (ai) => ai.status === 'loi_signed',
  ).length;

  const adminEmail = (process.env.ADMIN_EMAIL ?? '').trim().toLowerCase();
  const isProtectedAccount =
    investor.user.id === session.user.id ||
    (adminEmail.length > 0 && investor.user.email.toLowerCase() === adminEmail);

  return (
    <>
      <SiteHeader />
      <AdminNav active="investors" />
      <main id="main" className="flex-1">
        <header className="border-b border-line">
          <div className="container-wide py-8">
            <div className="flex items-end justify-between flex-wrap gap-4">
              <div>
                <p className="text-xs uppercase tracking-widest text-accent-muted font-semibold">
                  Admin · Investor detail
                </p>
                <h1 className="text-2xl md:text-3xl font-semibold tracking-tight mt-1">
                  {investor.displayName}
                </h1>
                <p className="text-sm text-ink-muted mt-1">
                  <span className="nums">{investor.user.email}</span>
                  <span className="mx-2 text-ink-subtle">·</span>
                  Accredited{' '}
                  <strong className="text-ink uppercase">
                    {investor.accreditedStatus}
                  </strong>
                </p>
              </div>
              {!isProtectedAccount && (
                <AdminDeleteUserButton
                  userId={investor.user.id}
                  email={investor.user.email}
                  reason="investor"
                />
              )}
            </div>
          </div>
        </header>

        <section className="border-b border-line">
          <div className="container-wide py-6 grid gap-3 md:grid-cols-4 text-sm">
            <Stat label="Signed up" value={investor.user.createdAt.toISOString().slice(0, 10)} />
            <Stat label="Days on platform" value={accountAgeDays.toLocaleString()} />
            <Stat label="Active intents" value={activeIntents.length.toLocaleString()} />
            <Stat
              label="Total interest"
              value={totalInterest > 0 ? fmtUsd(totalInterest) : '-'}
            />
          </div>
        </section>

        <section className="border-b border-line">
          <div className="container-wide py-6">
            <div className="flex items-end justify-between mb-3 flex-wrap gap-3">
              <h2 className="text-sm uppercase tracking-wider text-ink-subtle">
                Allocation intents
              </h2>
              <span className="text-xs text-ink-muted">
                <span className="nums text-ink font-medium">{signedLoiCount}</span> signed
                LOI{signedLoiCount === 1 ? '' : 's'}
              </span>
            </div>
            {investor.allocationIntents.length === 0 ? (
              <p className="text-sm text-ink-muted">
                No allocation intents on file.
              </p>
            ) : (
              <div className="overflow-hidden rounded-xl border border-line shadow-soft">
                <table className="w-full text-sm">
                  <thead className="bg-canvas-alt text-xs uppercase tracking-wider text-ink-subtle">
                    <tr>
                      <th className="text-left p-3">Trader</th>
                      <th className="text-left p-3">Trader status</th>
                      <th className="text-right p-3">Amount</th>
                      <th className="text-left p-3">Status</th>
                      <th className="text-left p-3">LOI</th>
                      <th className="text-left p-3">First expressed</th>
                    </tr>
                  </thead>
                  <tbody>
                    {investor.allocationIntents.map((ai) => (
                      <tr key={ai.id} className="border-t border-ink/5">
                        <td className="p-3">
                          <Link
                            href={`/t/${ai.trader.publicSlug}` as `/t/${string}`}
                            className="font-medium hover:underline"
                          >
                            {ai.trader.displayName}
                          </Link>
                        </td>
                        <td className="p-3 text-xs uppercase tracking-wider text-ink-muted">
                          {ai.trader.status}
                        </td>
                        <td className="p-3 text-right nums">
                          {fmtUsd(Number(ai.amountUsd))}
                        </td>
                        <td className="p-3 text-xs">
                          <IntentBadge status={ai.status} />
                        </td>
                        <td className="p-3 text-xs">
                          {ai.letterOfIntent ? (
                            ai.letterOfIntent.signedAt ? (
                              <span className="text-success font-medium">Signed</span>
                            ) : (
                              <span className="text-ink-muted">Pending</span>
                            )
                          ) : (
                            <span className="text-ink-subtle">-</span>
                          )}
                        </td>
                        <td className="p-3 text-ink-subtle nums text-xs">
                          {ai.createdAt.toISOString().slice(0, 10)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>

        {investor.watchlistItems.length > 0 && (
          <section className="border-b border-line">
            <div className="container-wide py-6">
              <h2 className="text-sm uppercase tracking-wider text-ink-subtle mb-3">
                Watchlist
              </h2>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {investor.watchlistItems.map((w) => (
                  <Link
                    key={w.id}
                    href={`/t/${w.trader.publicSlug}` as `/t/${string}`}
                    className="text-sm border border-line bg-canvas px-3 py-2 hover:border-line-strong transition-colors"
                  >
                    <p className="font-medium truncate">{w.trader.displayName}</p>
                    <p className="text-xs text-ink-subtle nums">
                      /t/{w.trader.publicSlug}
                    </p>
                  </Link>
                ))}
              </div>
            </div>
          </section>
        )}

        <section className="border-t border-line bg-canvas-alt">
          <div className="container-wide py-4 flex items-center justify-between text-xs">
            <Link
              href="/admin/investors"
              className="text-ink-muted hover:text-ink underline underline-offset-4 decoration-line"
            >
              ← Back to investor queue
            </Link>
            {isProtectedAccount && (
              <span className="text-ink-subtle italic">
                Account deletion is disabled for this row (operator&apos;s own account or
                ADMIN_EMAIL).
              </span>
            )}
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-line bg-canvas p-3">
      <p className="text-[10px] uppercase tracking-[0.16em] text-ink-subtle font-medium">
        {label}
      </p>
      <p className="mt-1 text-base font-medium nums">{value}</p>
    </div>
  );
}

function IntentBadge({ status }: { status: string }) {
  const cls =
    status === 'loi_signed'
      ? 'bg-success/10 text-success font-medium'
      : status === 'active'
        ? 'bg-accent/10 text-accent-muted font-medium'
        : status === 'withdrawn' || status === 'closed'
          ? 'bg-ink/10 text-ink-subtle'
          : 'bg-canvas-alt text-ink-muted';
  return <span className={'rounded px-2 py-0.5 ' + cls}>{status}</span>;
}
