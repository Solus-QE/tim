import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { TraderCard } from '@/components/trader-card';
import { loadVerifiedTraderCards, sortTraders, type SortKey } from '@/lib/traders';

export const metadata: Metadata = {
  title: 'Marketplace — Verified algorithmic traders',
  description:
    'Browse cryptographically verified algorithmic trading track records on tim. All trades hash-chained and tamper-evident.',
};

const SORTS: { key: SortKey; label: string }[] = [
  { key: 'return', label: 'Total return' },
  { key: 'sharpe', label: 'Sharpe ratio' },
  { key: 'drawdown', label: 'Lowest drawdown' },
  { key: 'name', label: 'Name' },
];

type SearchParams = Promise<{ sort?: string }>;

function asSortKey(value: string | undefined): SortKey {
  if (value === 'sharpe' || value === 'drawdown' || value === 'name' || value === 'return') {
    return value;
  }
  return 'return';
}

export default async function MarketplacePage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const params = await searchParams;
  const sort = asSortKey(params.sort);

  const traders = await loadVerifiedTraderCards();
  const sorted = sortTraders(traders, sort);

  return (
    <>
      <SiteHeader />
      <main className="flex-1">
        <header className="border-b border-ink/10">
          <div className="container-wide py-10">
            <p className="text-xs uppercase tracking-widest text-accent font-semibold">
              Marketplace
            </p>
            <h1 className="text-3xl md:text-4xl font-semibold tracking-tight mt-2">
              {sorted.length} verified algorithmic trader{sorted.length === 1 ? '' : 's'}
            </h1>
            <p className="mt-3 text-ink-muted max-w-2xl leading-relaxed">
              Every track record below is cryptographically verified. The trades and the chain
              root for each profile are public — anyone can independently re-hash and confirm.
              All currently-listed traders are seeded demos while we onboard real applicants;
              their profiles are clearly marked.
            </p>
          </div>
        </header>

        <section>
          <div className="container-wide py-8">
            <div className="mb-6 flex items-center gap-2 flex-wrap">
              <span className="text-sm text-ink-subtle mr-1">Sort by</span>
              {SORTS.map((s) => (
                <SortPill key={s.key} active={s.key === sort} sortKey={s.key} label={s.label} />
              ))}
            </div>
            {sorted.length === 0 ? (
              <div className="rounded-lg border border-ink/10 bg-canvas-alt p-10 text-center">
                <p className="text-ink-muted">No verified traders yet. Check back soon.</p>
              </div>
            ) : (
              <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                {sorted.map((t) => (
                  <TraderCard key={t.publicSlug} trader={t} />
                ))}
              </div>
            )}
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}

function SortPill({ active, sortKey, label }: { active: boolean; sortKey: SortKey; label: string }) {
  const href = `/marketplace?sort=${sortKey}` as const;
  return (
    <Link
      href={href}
      className={
        'px-3 py-1.5 rounded-full text-sm transition-colors border ' +
        (active
          ? 'bg-accent text-accent-fg border-accent'
          : 'border-ink/15 text-ink-muted hover:bg-canvas-alt')
      }
      prefetch={false}
    >
      {label}
    </Link>
  );
}
