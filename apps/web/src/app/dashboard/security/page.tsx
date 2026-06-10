import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { requireSession } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { AccountSecurityPanel } from '@/components/account-security-panel';

export const metadata: Metadata = {
  title: 'Account security',
  robots: { index: false },
};

export default async function DashboardSecurityPage() {
  const session = await requireSession();
  const account = await prisma.user.findUnique({
    where: { id: session.user.id },
    include: {
      totpCredential: true,
      sessions: {
        where: {
          revokedAt: null,
          expiresAt: { gt: new Date() },
        },
        orderBy: { lastSeenAt: 'desc' },
        take: 8,
      },
    },
  });
  if (!account) notFound();

  return (
    <>
      <SiteHeader />
      <main id="main" className="flex-1">
        <header className="border-b border-line">
          <div className="container-wide pt-14 pb-10 md:pt-16 md:pb-12">
            <h1 className="display text-3xl md:text-4xl leading-[1.05] text-ink">
              Account security.
            </h1>
            <p className="mt-4 max-w-2xl text-sm leading-relaxed text-ink-muted">
              Password sign-in, email verification, two-factor authentication, and
              server-side session revocation now live here.
            </p>
          </div>
        </header>

        <section>
          <div className="container-wide py-8">
            <div className="mb-6 grid gap-3 text-sm md:grid-cols-3">
              <SecurityStat
                label="Email"
                value={account.emailVerifiedAt ? 'Verified' : 'Unverified'}
                muted={!account.emailVerifiedAt}
              />
              <SecurityStat
                label="Password"
                value={account.passwordHash ? 'Set' : 'Not set'}
                muted={!account.passwordHash}
              />
              <SecurityStat
                label="Two-factor"
                value={account.totpCredential?.enabledAt ? 'Enabled' : 'Off'}
                muted={!account.totpCredential?.enabledAt}
              />
            </div>

            <AccountSecurityPanel
              initialHasPassword={!!account.passwordHash}
              emailVerified={!!account.emailVerifiedAt}
              initialTwoFactorEnabled={!!account.totpCredential?.enabledAt}
            />
          </div>
        </section>

        <section className="border-t border-line bg-canvas-alt">
          <div className="container-wide py-8">
            <h2 className="display text-2xl font-bold tracking-tight text-ink">Active sessions</h2>
            <p className="mt-1 text-sm text-ink-muted">
              Password changes and 2FA changes revoke other active sessions.
            </p>
            <div className="mt-4 overflow-hidden rounded-xl border border-line bg-canvas">
              <table className="w-full text-sm">
                <thead className="bg-canvas-alt text-xs uppercase text-ink-subtle">
                  <tr>
                    <th className="p-3 text-left">Device</th>
                    <th className="p-3 text-left">Last active</th>
                    <th className="p-3 text-left">Expires</th>
                    <th className="p-3 text-left">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {account.sessions.map((row) => (
                    <tr key={row.id} className="border-t border-line">
                      <td className="max-w-[28rem] truncate p-3 text-ink-muted">
                        {row.userAgent || 'Unknown client'}
                      </td>
                      <td className="p-3 nums text-ink-subtle">
                        {row.lastSeenAt.toLocaleString('en-US')}
                      </td>
                      <td className="p-3 nums text-ink-subtle">
                        {row.expiresAt.toLocaleDateString('en-US')}
                      </td>
                      <td className="p-3">
                        <span
                          className={
                            'rounded px-2 py-1 text-xs font-medium ' +
                            (row.id === session.sessionId
                              ? 'bg-success/10 text-success'
                              : 'bg-canvas-alt text-ink-muted')
                          }
                        >
                          {row.id === session.sessionId ? 'Current' : 'Active'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}

function SecurityStat({
  label,
  value,
  muted,
}: {
  label: string;
  value: string;
  muted?: boolean;
}) {
  return (
    <div className="rounded-xl border border-line bg-canvas p-4">
      <p className="text-xs uppercase tracking-wider text-ink-subtle">{label}</p>
      <p className={'mt-1 font-semibold ' + (muted ? 'text-ink-muted' : 'text-ink')}>
        {value}
      </p>
    </div>
  );
}
