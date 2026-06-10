import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdmin } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { AdminNav } from '@/components/admin-nav';
import { AdminDeleteUserButton } from '@/components/admin-delete-user-button';
import { AdminDecisionButtons } from '@/components/admin-decision-buttons';
import { isLikelyCuid } from '@/lib/route-guards';
import { fmtPct, fmtPctUnsigned, fmtRatio, fmtUsd, shortHash } from '@/lib/utils';

export const metadata: Metadata = {
  title: 'Admin · Trader detail',
  robots: { index: false },
};

type Params = { id: string };

/**
 * Admin-only trader detail view.
 *
 * Shows everything an operator might want before approving, rejecting, or
 * removing a trader:
 *   - account age (since-signup) + status
 *   - latest performance snapshot + history
 *   - allocation intents from investors (who, how much, status)
 *   - delete button (only visible to admin)
 */
export default async function AdminTraderDetailPage({
  params,
}: {
  params: Promise<Params>;
}) {
  const session = await requireAdmin();
  const { id } = await params;

  // 404 on a malformed id rather than letting Prisma hit a runtime error.
  // We do the same cuid shape check in the trader-decision API.
  if (!isLikelyCuid(id)) notFound();

  const trader = await prisma.traderProfile.findUnique({
    where: { id },
    include: {
      user: { select: { id: true, email: true, createdAt: true, role: true } },
      performanceSnapshots: { orderBy: { asOf: 'desc' }, take: 30 },
      verificationAnchors: { orderBy: { anchoredAt: 'desc' }, take: 5 },
      allocationIntents: {
        include: {
          investor: {
            select: { id: true, displayName: true, accreditedStatus: true },
          },
          letterOfIntent: { select: { id: true, signedAt: true } },
        },
        orderBy: { updatedAt: 'desc' },
      },
    },
  });
  if (!trader) notFound();

  const latest = trader.performanceSnapshots[0] ?? null;
  const latestAnchor = trader.verificationAnchors[0] ?? null;
  const accountAgeDays = Math.floor(
    (Date.now() - new Date(trader.user.createdAt).getTime()) / 86_400_000,
  );

  const activeIntents = trader.allocationIntents.filter((ai) =>
    ['interest', 'loi_requested', 'loi_signed', 'active'].includes(ai.status),
  );
  const totalInterest = activeIntents.reduce(
    (sum, ai) => sum + Number(ai.amountUsd),
    0,
  );
  const signedLoiCount = trader.allocationIntents.filter(
    (ai) => ai.status === 'loi_signed',
  ).length;
  const activeSubscriptionCount = trader.allocationIntents.filter(
    (ai) => ai.status === 'active',
  ).length;

  // Block delete UI from showing for the operator's own account or for the
  // configured ADMIN_EMAIL holder. The DELETE API enforces both server-side
  // too; the conditional here is just to keep the button out of view when
  // it would always fail.
  const adminEmail = (process.env.ADMIN_EMAIL ?? '').trim().toLowerCase();
  const isProtectedAccount =
    trader.user.id === session.user.id ||
    (adminEmail.length > 0 && trader.user.email.toLowerCase() === adminEmail);

  return (
    <>
      <SiteHeader />
      <AdminNav active="traders" />
      <main id="main" className="flex-1">
        <header className="border-b border-line">
          <div className="container-wide py-8">
            <div className="flex items-end justify-between flex-wrap gap-4">
              <div>
                <p className="text-xs uppercase tracking-widest text-accent-muted font-semibold">
                  Admin · Trader detail
                </p>
                <h1 className="text-2xl md:text-3xl font-semibold tracking-tight mt-1">
                  {trader.displayName}
                </h1>
                <p className="text-sm text-ink-muted mt-1">
                  <Link
                    href={`/t/${trader.publicSlug}` as `/t/${string}`}
                    className="text-accent-muted hover:underline"
                  >
                    /t/{trader.publicSlug}
                  </Link>
                  <span className="mx-2 text-ink-subtle">·</span>
                  <span className="nums">{trader.user.email}</span>
                  <span className="mx-2 text-ink-subtle">·</span>
                  Account{' '}
                  <strong className="text-ink uppercase">{trader.status}</strong>
                </p>
              </div>
              <div className="flex items-center gap-4">
                <AdminDecisionButtons traderId={trader.id} status={trader.status} />
                {!isProtectedAccount && (
                  <AdminDeleteUserButton
                    userId={trader.user.id}
                    email={trader.user.email}
                    reason="trader"
                  />
                )}
              </div>
            </div>
          </div>
        </header>

        {/* Account + chain summary */}
        <section className="border-b border-line">
          <div className="container-wide py-6 grid gap-3 md:grid-cols-4 text-sm">
            <Stat label="Signed up" value={trader.user.createdAt.toISOString().slice(0, 10)} />
            <Stat label="Days on platform" value={accountAgeDays.toLocaleString()} />
            <Stat
              label="Chain length"
              value={(latest?.tradeCount ?? 0).toLocaleString()}
            />
            <Stat
              label="Latest root"
              value={latestAnchor ? shortHash(latestAnchor.rootHash, 8, 6) : '-'}
              mono
            />
          </div>
        </section>

        {/* Performance summary */}
        <section className="border-b border-line">
          <div className="container-wide py-6">
            <h2 className="text-sm uppercase tracking-wider text-ink-subtle mb-3">
              Performance since signup
            </h2>
            {latest ? (
              <div className="grid gap-3 md:grid-cols-6">
                <PerfStat
                  label="Total return"
                  value={fmtPct(latest.totalReturn ? Number(latest.totalReturn) : 0)}
                  tone={Number(latest.totalReturn ?? 0) >= 0 ? 'positive' : 'negative'}
                />
                <PerfStat
                  label="Monthly"
                  value={fmtPct(latest.monthlyReturn ? Number(latest.monthlyReturn) : null)}
                />
                <PerfStat
                  label="Sharpe"
                  value={fmtRatio(latest.sharpe ? Number(latest.sharpe) : null)}
                />
                <PerfStat
                  label="Sortino"
                  value={fmtRatio(latest.sortino ? Number(latest.sortino) : null)}
                />
                <PerfStat
                  label="Max DD"
                  value={fmtPctUnsigned(
                    latest.maxDrawdown ? Number(latest.maxDrawdown) : 0,
                    1,
                  )}
                  tone="negative"
                />
                <PerfStat
                  label="Win rate"
                  value={fmtPctUnsigned(
                    latest.winRate ? Number(latest.winRate) : null,
                    1,
                  )}
                />
              </div>
            ) : (
              <p className="text-sm text-ink-muted">No performance snapshot yet.</p>
            )}
          </div>
        </section>

        {/* Snapshot history */}
        {trader.performanceSnapshots.length > 0 && (
          <section className="border-b border-line">
            <div className="container-wide py-6">
              <h2 className="text-sm uppercase tracking-wider text-ink-subtle mb-3">
                Snapshot history (newest first, up to 30)
              </h2>
              <div className="overflow-hidden rounded-xl border border-line shadow-soft">
                <table className="w-full text-sm">
                  <thead className="bg-canvas-alt text-xs uppercase tracking-wider text-ink-subtle">
                    <tr>
                      <th className="text-left p-3">As of</th>
                      <th className="text-right p-3">Equity</th>
                      <th className="text-right p-3">Return</th>
                      <th className="text-right p-3">Sharpe</th>
                      <th className="text-right p-3">Max DD</th>
                      <th className="text-right p-3">Trades</th>
                    </tr>
                  </thead>
                  <tbody className="nums">
                    {trader.performanceSnapshots.map((s) => (
                      <tr key={s.id} className="border-t border-ink/5">
                        <td className="p-3 text-ink-muted text-xs">
                          {s.asOf.toISOString().slice(0, 10)}
                        </td>
                        <td className="p-3 text-right">{fmtUsd(Number(s.equity))}</td>
                        <td
                          className={
                            'p-3 text-right ' +
                            (Number(s.totalReturn ?? 0) >= 0
                              ? 'text-success'
                              : 'text-danger')
                          }
                        >
                          {fmtPct(s.totalReturn ? Number(s.totalReturn) : 0)}
                        </td>
                        <td className="p-3 text-right">
                          {fmtRatio(s.sharpe ? Number(s.sharpe) : null)}
                        </td>
                        <td className="p-3 text-right text-danger">
                          {fmtPctUnsigned(
                            s.maxDrawdown ? Number(s.maxDrawdown) : 0,
                            1,
                          )}
                        </td>
                        <td className="p-3 text-right text-ink-subtle">
                          {s.tradeCount.toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}

        {/* Investor allocations */}
        <section className="border-b border-line">
          <div className="container-wide py-6">
            <div className="flex items-end justify-between mb-3 flex-wrap gap-3">
              <div>
                <h2 className="text-sm uppercase tracking-wider text-ink-subtle">
                  Investors who allocated to this trader
                </h2>
                <p className="text-xs text-ink-subtle mt-1">
                  Pre-license: non-binding expressions of interest. No money has moved.
                </p>
              </div>
              <div className="flex items-center gap-4 text-xs text-ink-muted">
                <span>
                  <span className="nums text-ink font-medium">
                    {activeIntents.length}
                  </span>{' '}
                  active
                </span>
                <span>
                  <span className="nums text-ink font-medium">
                    {fmtUsd(totalInterest)}
                  </span>{' '}
                  combined
                </span>
                <span>
                  <span className="nums text-ink font-medium">{signedLoiCount}</span>{' '}
                  signed LOI{signedLoiCount === 1 ? '' : 's'}
                </span>
                <span>
                  <span className="nums text-ink font-medium">
                    {activeSubscriptionCount}
                  </span>{' '}
                  active mirror{activeSubscriptionCount === 1 ? '' : 's'}
                </span>
              </div>
            </div>

            {trader.allocationIntents.length === 0 ? (
              <p className="text-sm text-ink-muted">
                No investor has expressed interest yet.
              </p>
            ) : (
              <div className="overflow-hidden rounded-xl border border-line shadow-soft">
                <table className="w-full text-sm">
                  <thead className="bg-canvas-alt text-xs uppercase tracking-wider text-ink-subtle">
                    <tr>
                      <th className="text-left p-3">Investor</th>
                      <th className="text-left p-3">Accredited</th>
                      <th className="text-right p-3">Amount</th>
                      <th className="text-left p-3">Status</th>
                      <th className="text-left p-3">LOI</th>
                      <th className="text-left p-3">First expressed</th>
                      <th className="text-left p-3">Last update</th>
                    </tr>
                  </thead>
                  <tbody>
                    {trader.allocationIntents.map((ai) => (
                      <tr key={ai.id} className="border-t border-ink/5">
                        <td className="p-3 font-medium">{ai.investor.displayName}</td>
                        <td className="p-3 text-xs uppercase tracking-wider text-ink-muted">
                          {ai.investor.accreditedStatus}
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
                        <td className="p-3 text-ink-subtle nums text-xs">
                          {ai.updatedAt.toISOString().slice(0, 10)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>

        <section className="border-t border-line bg-canvas-alt">
          <div className="container-wide py-4 flex items-center justify-between text-xs">
            <Link
              href="/admin/traders"
              className="text-ink-muted hover:text-ink underline underline-offset-4 decoration-line"
            >
              ← Back to trader queue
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

function Stat({
  label,
  value,
  mono,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="rounded-xl border border-line bg-canvas p-3">
      <p className="text-[10px] uppercase tracking-[0.16em] text-ink-subtle font-medium">
        {label}
      </p>
      <p className={'mt-1 text-base font-medium ' + (mono ? 'nums text-xs' : 'nums')}>
        {value}
      </p>
    </div>
  );
}

function PerfStat({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: 'positive' | 'negative';
}) {
  const valueCls =
    tone === 'positive'
      ? 'text-success'
      : tone === 'negative'
        ? 'text-danger'
        : 'text-ink';
  return (
    <div className="rounded-xl border border-line bg-canvas p-3">
      <p className="text-[10px] uppercase tracking-[0.16em] text-ink-subtle font-medium">
        {label}
      </p>
      <p className={'mt-1 text-lg font-semibold nums ' + valueCls}>{value}</p>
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
