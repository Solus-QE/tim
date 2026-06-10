import type { Metadata } from 'next';
import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { AdminNav } from '@/components/admin-nav';
import { Button } from '@/components/ui/button';
import { CONTACT_TOPICS, isContactTopic, type ContactTopic } from '@/lib/contact';

export const metadata: Metadata = {
  title: 'Admin · Messages',
  robots: { index: false },
};

const PAGE_SIZE = 100;

const TOPIC_LABELS: Record<ContactTopic, string> = {
  general: 'General',
  privacy: 'Privacy',
  legal: 'Legal',
  accessibility: 'Accessibility',
  regulatory: 'Regulatory',
};

type SearchParams = Promise<{ topic?: string; page?: string }>;

export default async function AdminMessagesPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  await requireAdmin();

  const params = await searchParams;
  const topic = isContactTopic(params.topic) ? params.topic : undefined;
  const page = Math.max(1, parseInt(params.page ?? '1', 10) || 1);
  const skip = (page - 1) * PAGE_SIZE;

  const [total, totalByTopic, rows] = await Promise.all([
    prisma.contactMessage.count({ where: topic ? { topic } : undefined }),
    prisma.contactMessage.groupBy({
      by: ['topic'],
      _count: { _all: true },
    }),
    prisma.contactMessage.findMany({
      where: topic ? { topic } : undefined,
      orderBy: { createdAt: 'desc' },
      skip,
      take: PAGE_SIZE,
    }),
  ]);
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const counts = Object.fromEntries(
    totalByTopic.map((r) => [r.topic, r._count._all]),
  ) as Record<string, number>;
  const allTotal = CONTACT_TOPICS.reduce((sum, t) => sum + (counts[t] ?? 0), 0);

  return (
    <>
      <SiteHeader />
      <AdminNav active="messages" />
      <main id="main" className="flex-1">
        <header className="border-b border-line">
          <div className="container-wide py-8">
            <p className="text-xs uppercase tracking-widest text-accent-muted font-semibold">
              Admin · Messages
            </p>
            <h1 className="text-2xl md:text-3xl font-semibold tracking-tight mt-1">
              Contact messages
            </h1>
            <p className="mt-2 text-ink-muted text-sm max-w-2xl">
              Messages sent through the waitlist/contact form. Append-only: a repeat
              message from the same email is a new row, never an overwrite. Privacy,
              legal, accessibility, and regulatory topics arrive here from the legal
              pages. Newest first.
            </p>
          </div>
        </header>

        <section className="border-b border-line">
          <div className="container-wide py-6 flex items-center justify-between flex-wrap gap-4">
            <nav className="flex items-center gap-1 text-sm flex-wrap">
              <TopicFilter active={!topic} label={`All (${allTotal})`} href="/admin/messages" />
              {CONTACT_TOPICS.map((t) => (
                <TopicFilter
                  key={t}
                  active={topic === t}
                  label={`${TOPIC_LABELS[t]} (${counts[t] ?? 0})`}
                  href={`/admin/messages?topic=${t}`}
                />
              ))}
            </nav>
            <Button asChild variant="outline" size="sm">
              <a
                href={`/api/admin/messages/export${topic ? `?topic=${topic}` : ''}`}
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
              <p className="text-sm text-ink-muted">No messages match this filter.</p>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-line shadow-soft">
                <table className="w-full text-sm">
                  <thead className="bg-canvas-alt text-xs uppercase tracking-wider text-ink-subtle">
                    <tr>
                      <th className="text-left p-3">Received</th>
                      <th className="text-left p-3">Email</th>
                      <th className="text-left p-3">Topic</th>
                      <th className="text-left p-3">Persona</th>
                      <th className="text-left p-3">Source</th>
                      <th className="text-left p-3">Message</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((m) => (
                      <tr key={m.id} className="border-t border-ink/5 align-top">
                        <td className="p-3 nums text-xs text-ink-subtle whitespace-nowrap">
                          {m.createdAt.toISOString().slice(0, 10)}
                        </td>
                        <td className="p-3 nums text-xs">{m.email}</td>
                        <td className="p-3 text-ink-muted text-xs">{TOPIC_LABELS[m.topic]}</td>
                        <td className="p-3 text-ink-subtle text-xs">{m.persona ?? '-'}</td>
                        <td className="p-3 text-ink-subtle text-xs">{m.source ?? '-'}</td>
                        <td className="p-3 text-xs text-ink-muted max-w-md whitespace-pre-wrap break-words">
                          {m.message}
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
                        `/admin/messages?${new URLSearchParams({
                          ...(topic ? { topic } : {}),
                          page: String(page - 1),
                        }).toString()}` as `/admin/messages`
                      }
                      className="text-ink-muted hover:text-ink"
                    >
                      ← Prev
                    </Link>
                  )}
                  {page < pageCount && (
                    <Link
                      href={
                        `/admin/messages?${new URLSearchParams({
                          ...(topic ? { topic } : {}),
                          page: String(page + 1),
                        }).toString()}` as `/admin/messages`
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

function TopicFilter({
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
      href={href as `/admin/messages`}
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
