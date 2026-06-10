import type { Metadata } from 'next';
import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { AdminNav } from '@/components/admin-nav';
import { Button } from '@/components/ui/button';

export const metadata: Metadata = {
  title: 'Admin · Subscriptions',
  robots: { index: false },
};

const PAGE_SIZE = 100;

type SearchParams = Promise<{ persona?: string; page?: string }>;

export default async function AdminSubscriptionsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  await requireAdmin();

  const params = await searchParams;
  const persona =
    params.persona === 'trader' || params.persona === 'investor' || params.persona === 'both'
      ? params.persona
      : undefined;
  const page = Math.max(1, parseInt(params.page ?? '1', 10) || 1);
  const skip = (page - 1) * PAGE_SIZE;

  const [total, totalByPersona, rows] = await Promise.all([
    prisma.emailSubscription.count({ where: persona ? { persona } : undefined }),
    prisma.emailSubscription.groupBy({
      by: ['persona'],
      _count: { _all: true },
    }),
    prisma.emailSubscription.findMany({
      where: persona ? { persona } : undefined,
      orderBy: { createdAt: 'desc' },
      skip,
      take: PAGE_SIZE,
    }),
  ]);
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const counts = Object.fromEntries(
    totalByPersona.map((r) => [r.persona, r._count._all]),
  ) as Record<string, number>;
  const allTotal =
    (counts.trader ?? 0) + (counts.investor ?? 0) + (counts.both ?? 0);

  return (
    <>
      <SiteHeader />
      <AdminNav active="subscriptions" />
      <main id="main" className="flex-1">
        <header className="border-b border-line">
          <div className="container-wide py-8">
            <p className="text-xs uppercase tracking-widest text-accent-muted font-semibold">
              Admin · Subscriptions
            </p>
            <h1 className="text-2xl md:text-3xl font-semibold tracking-tight mt-1">
              Waitlist
            </h1>
            <p className="mt-2 text-ink-muted text-sm max-w-2xl">
              Email captures from the landing page. Persona reflects what they declared
              at signup (investor / trader / both). Newest first.
            </p>
          </div>
        </header>

        <section className="border-b border-line">
          <div className="container-wide py-6 flex items-center justify-between flex-wrap gap-4">
            <nav className="flex items-center gap-1 text-sm">
              <PersonaFilter active={!persona} label={`All (${allTotal})`} href="/admin/subscriptions" />
              <PersonaFilter
                active={persona === 'investor'}
                label={`Investors (${counts.investor ?? 0})`}
                href="/admin/subscriptions?persona=investor"
              />
              <PersonaFilter
                active={persona === 'trader'}
                label={`Traders (${counts.trader ?? 0})`}
                href="/admin/subscriptions?persona=trader"
              />
              <PersonaFilter
                active={persona === 'both'}
                label={`Both (${counts.both ?? 0})`}
                href="/admin/subscriptions?persona=both"
              />
            </nav>
            <Button asChild variant="outline" size="sm">
              <a
                href={`/api/admin/subscriptions/export${persona ? `?persona=${persona}` : ''}`}
                download
              >
                Download CSV
              </a>
            </Button>
          </div>
        </section>

        <section>
          <div className="container-wide py-8">
            {rows.length === 0 ? (
              <p className="text-sm text-ink-muted">No subscriptions match this filter.</p>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-line shadow-soft">
                <table className="w-full text-sm">
                  <thead className="bg-canvas-alt text-xs uppercase tracking-wider text-ink-subtle">
                    <tr>
                      <th className="text-left p-3">Email</th>
                      <th className="text-left p-3">Persona</th>
                      <th className="text-left p-3">Source</th>
                      <th className="text-right p-3">Signed up</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((s) => (
                      <tr key={s.id} className="border-t border-ink/5">
                        <td className="p-3 nums text-xs">{s.email}</td>
                        <td className="p-3 text-ink-muted">{s.persona}</td>
                        <td className="p-3 text-ink-subtle text-xs">{s.source ?? '-'}</td>
                        <td className="p-3 text-right nums text-xs text-ink-subtle">
                          {s.createdAt.toISOString().slice(0, 10)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {pageCount > 1 && (
              <div className="mt-6 flex items-center justify-between text-sm">
                <span className="text-ink-subtle">
                  Page {page} of {pageCount} · {total.toLocaleString()} total
                </span>
                <div className="flex items-center gap-2">
                  {page > 1 && (
                    <Link
                      href={
                        `/admin/subscriptions?${new URLSearchParams({
                          ...(persona ? { persona } : {}),
                          page: String(page - 1),
                        }).toString()}` as `/admin/subscriptions`
                      }
                      className="text-ink-muted hover:text-ink"
                    >
                      ← Prev
                    </Link>
                  )}
                  {page < pageCount && (
                    <Link
                      href={
                        `/admin/subscriptions?${new URLSearchParams({
                          ...(persona ? { persona } : {}),
                          page: String(page + 1),
                        }).toString()}` as `/admin/subscriptions`
                      }
                      className="text-ink-muted hover:text-ink"
                    >
                      Next →
                    </Link>
                  )}
                </div>
              </div>
            )}
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}

function PersonaFilter({
  active,
  label,
  href,
}: {
  active: boolean;
  label: string;
  href: string;
}) {
  return (
    <Link
      href={href as `/admin/subscriptions`}
      className={
        'px-3 py-1.5 text-sm transition-colors border-b ' +
        (active
          ? 'border-ink text-ink font-medium'
          : 'border-transparent text-ink-muted hover:text-ink')
      }
      prefetch={false}
    >
      {label}
    </Link>
  );
}
