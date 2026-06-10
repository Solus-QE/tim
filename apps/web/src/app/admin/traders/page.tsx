import type { Metadata } from 'next';
import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { AdminNav } from '@/components/admin-nav';
import { AdminTraderRow } from '@/components/admin-trader-row';
import { fmtPct, fmtPctUnsigned, fmtRatio } from '@/lib/utils';

export const metadata: Metadata = {
  title: 'Admin · Traders',
  robots: { index: false },
};

export default async function AdminTradersPage() {
  await requireAdmin();

  // Pull everything pending or recently acted on, newest first.
  const traders = await prisma.traderProfile.findMany({
    where: { isDemoSeed: false },
    include: {
      user: { select: { email: true } },
      performanceSnapshots: { orderBy: { asOf: 'desc' }, take: 1 },
      verificationAnchors: { orderBy: { anchoredAt: 'desc' }, take: 1 },
    },
    orderBy: { updatedAt: 'desc' },
  });

  const pending = traders.filter((t) => t.status === 'pending_verification');
  const decided = traders.filter((t) => t.status !== 'pending_verification');

  return (
    <>
      <SiteHeader />
      <AdminNav active="traders" />
      <main id="main" className="flex-1">
        <header className="border-b border-line">
          <div className="container-wide py-8">
            <p className="text-xs uppercase tracking-widest text-accent-muted font-semibold">
              Admin · Traders
            </p>
            <h1 className="text-2xl md:text-3xl font-semibold tracking-tight mt-1">
              {pending.length} trader{pending.length === 1 ? '' : 's'} awaiting review
            </h1>
            <p className="mt-2 text-ink-muted text-sm max-w-2xl">
              Approving makes the trader discoverable in the marketplace and leaderboard.
              The chain itself is verifiable from the moment they sign up, approval is
              about discoverability and surface-area liability, not trust.
            </p>
          </div>
        </header>
        <section>
          <div className="container-wide py-8">
            <h2 className="text-sm uppercase tracking-wider text-ink-subtle mb-3">Pending</h2>
            {pending.length === 0 ? (
              <p className="text-sm text-ink-muted">Nothing to review right now.</p>
            ) : (
              <div className="overflow-hidden rounded-xl border border-line shadow-soft">
                <table className="w-full text-sm">
                  <thead className="bg-canvas-alt text-xs uppercase tracking-wider text-ink-subtle">
                    <tr>
                      <th className="text-left p-3">Display name</th>
                      <th className="text-left p-3">Email</th>
                      <th className="text-right p-3">Return</th>
                      <th className="text-right p-3">Sharpe</th>
                      <th className="text-right p-3">Max DD</th>
                      <th className="text-right p-3">Trades</th>
                      <th className="text-left p-3">Root hash</th>
                      <th className="text-left p-3">Detail</th>
                      <th className="text-right p-3">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pending.map((t) => (
                      <AdminTraderRow
                        key={t.id}
                        id={t.id}
                        displayName={t.displayName}
                        slug={t.publicSlug}
                        email={t.user.email}
                        totalReturn={
                          t.performanceSnapshots[0]?.totalReturn
                            ? Number(t.performanceSnapshots[0].totalReturn)
                            : null
                        }
                        sharpe={
                          t.performanceSnapshots[0]?.sharpe
                            ? Number(t.performanceSnapshots[0].sharpe)
                            : null
                        }
                        maxDrawdown={
                          t.performanceSnapshots[0]?.maxDrawdown
                            ? Number(t.performanceSnapshots[0].maxDrawdown)
                            : null
                        }
                        tradeCount={t.performanceSnapshots[0]?.tradeCount ?? 0}
                        rootHash={t.verificationAnchors[0]?.rootHash ?? null}
                      />
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>

        {decided.length > 0 && (
          <section className="border-t border-line">
            <div className="container-wide py-8">
              <h2 className="text-sm uppercase tracking-wider text-ink-subtle mb-3">
                Recently decided
              </h2>
              <div className="overflow-hidden rounded-xl border border-line shadow-soft">
                <table className="w-full text-sm">
                  <thead className="bg-canvas-alt text-xs uppercase tracking-wider text-ink-subtle">
                    <tr>
                      <th className="text-left p-3">Display name</th>
                      <th className="text-left p-3">Status</th>
                      <th className="text-right p-3">Return</th>
                      <th className="text-right p-3">Sharpe</th>
                      <th className="text-right p-3">Max DD</th>
                      <th className="text-right p-3">Trades</th>
                      <th className="text-right p-3">Detail</th>
                      <th className="text-right p-3">Profile</th>
                    </tr>
                  </thead>
                  <tbody>
                    {decided.map((t) => (
                      <tr key={t.id} className="border-t border-ink/5">
                        <td className="p-3">{t.displayName}</td>
                        <td className="p-3 text-ink-muted">{t.status}</td>
                        <td className="p-3 text-right nums">
                          {fmtPct(
                            t.performanceSnapshots[0]?.totalReturn
                              ? Number(t.performanceSnapshots[0].totalReturn)
                              : null,
                          )}
                        </td>
                        <td className="p-3 text-right nums">
                          {fmtRatio(
                            t.performanceSnapshots[0]?.sharpe
                              ? Number(t.performanceSnapshots[0].sharpe)
                              : null,
                          )}
                        </td>
                        <td className="p-3 text-right nums text-danger">
                          {fmtPctUnsigned(
                            t.performanceSnapshots[0]?.maxDrawdown
                              ? Number(t.performanceSnapshots[0].maxDrawdown)
                              : null,
                            1,
                          )}
                        </td>
                        <td className="p-3 text-right nums text-ink-subtle">
                          {t.performanceSnapshots[0]?.tradeCount ?? 0}
                        </td>
                        <td className="p-3 text-right">
                          <Link
                            href={`/admin/traders/${t.id}` as `/admin/traders/${string}`}
                            className="text-xs text-accent-muted hover:underline"
                          >
                            View →
                          </Link>
                        </td>
                        <td className="p-3 text-right">
                          <Link
                            href={`/t/${t.publicSlug}`}
                            className="text-accent-muted hover:underline"
                          >
                            Profile →
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}
      </main>
      <SiteFooter />
    </>
  );
}
