import type { Metadata } from 'next';
import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { AdminNav } from '@/components/admin-nav';
import { AdminInvestorRow } from '@/components/admin-investor-row';
import { fmtUsd } from '@/lib/utils';

export const metadata: Metadata = {
  title: 'Admin · Investors',
  robots: { index: false },
};

export default async function AdminInvestorsPage() {
  await requireAdmin();

  // Pending = self-declared accredited but not yet admin-verified.
  // We also pull recently-decided rows so the admin can re-check or
  // reverse a decision without going to a separate page.
  const investors = await prisma.investorProfile.findMany({
    include: {
      user: { select: { email: true } },
      allocationIntents: {
        where: { status: { in: ['interest', 'loi_requested', 'loi_signed', 'active'] } },
        select: { amountUsd: true, status: true },
      },
    },
    orderBy: { updatedAt: 'desc' },
  });

  const pending = investors.filter((i) => i.accreditedStatus === 'pending');
  const decided = investors.filter((i) => i.accreditedStatus !== 'pending');

  return (
    <>
      <SiteHeader />
      <AdminNav active="investors" />
      <main id="main" className="flex-1">
        <header className="border-b border-line">
          <div className="container-wide py-8">
            <p className="text-xs uppercase tracking-widest text-accent-muted font-semibold">
              Admin · Investors
            </p>
            <h1 className="text-2xl md:text-3xl font-semibold tracking-tight mt-1">
              {pending.length} investor{pending.length === 1 ? '' : 's'} awaiting review
            </h1>
            <p className="mt-2 text-ink-muted text-sm max-w-2xl">
              Approving flips the investor to <strong>verified</strong> for 90 days and
              unlocks express-interest and LOI flows. Rejecting marks them{' '}
              <strong>rejected</strong>; they can be re-approved later if they prove
              status through Parallel Markets.
            </p>
          </div>
        </header>

        <section>
          <div className="container-wide py-8">
            <h2 className="text-sm uppercase tracking-wider text-ink-subtle mb-3">Pending</h2>
            {pending.length === 0 ? (
              <p className="text-sm text-ink-muted">No investors awaiting review.</p>
            ) : (
              <div className="overflow-hidden rounded-xl border border-line shadow-soft">
                <table className="w-full text-sm">
                  <thead className="bg-canvas-alt text-xs uppercase tracking-wider text-ink-subtle">
                    <tr>
                      <th className="text-left p-3">Display name</th>
                      <th className="text-left p-3">Email</th>
                      <th className="text-left p-3">Status</th>
                      <th className="text-left p-3">Signed up</th>
                      <th className="text-right p-3">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pending.map((i) => (
                      <AdminInvestorRow
                        key={i.id}
                        id={i.id}
                        displayName={i.displayName}
                        email={i.user.email}
                        accreditedStatus={i.accreditedStatus}
                        createdAt={i.createdAt.toISOString().slice(0, 10)}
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
                      <th className="text-left p-3">Email</th>
                      <th className="text-left p-3">Status</th>
                      <th className="text-right p-3">Intents</th>
                      <th className="text-right p-3">Total interest</th>
                      <th className="text-left p-3">Signed up</th>
                    </tr>
                  </thead>
                  <tbody>
                    {decided.map((i) => {
                      const totalInterest = i.allocationIntents.reduce(
                        (sum, ai) => sum + Number(ai.amountUsd),
                        0,
                      );
                      return (
                        <tr key={i.id} className="border-t border-ink/5">
                          <td className="p-3">
                            <div className="font-medium">{i.displayName}</div>
                          </td>
                          <td className="p-3 text-ink-muted text-xs">{i.user.email}</td>
                          <td className="p-3 text-ink-muted text-xs uppercase tracking-wider">
                            <StatusBadge status={i.accreditedStatus} />
                          </td>
                          <td className="p-3 text-right nums text-ink-subtle">
                            {i.allocationIntents.length}
                          </td>
                          <td className="p-3 text-right nums text-ink-muted">
                            {totalInterest > 0 ? fmtUsd(totalInterest) : '-'}
                          </td>
                          <td className="p-3 text-ink-subtle nums text-xs">
                            {i.createdAt.toISOString().slice(0, 10)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}

        <section className="border-t border-line bg-canvas-alt">
          <div className="container-wide py-6 text-xs text-ink-subtle">
            Pre-license, self-declared accredited is enough to flip the bit. Production
            replaces this queue with the Parallel Markets webhook flow per SEC Rule
            506(c).{' '}
            <Link href="/legal/regulatory" className="text-accent-muted underline underline-offset-4 hover:text-ink">
              Read the regulatory status →
            </Link>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}

function StatusBadge({ status }: { status: string }) {
  const cls =
    status === 'verified'
      ? 'bg-success/10 text-success font-medium'
      : status === 'rejected'
        ? 'bg-danger/10 text-danger font-medium'
        : status === 'expired'
          ? 'bg-warn/10 text-warn'
          : 'bg-canvas-alt text-ink-muted';
  return <span className={'rounded px-2 py-0.5 ' + cls}>{status}</span>;
}
