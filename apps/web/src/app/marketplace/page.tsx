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
        <header className="border-b border-line">
          <div className="container-wide pt-14 pb-12 md:pt-16 md:pb-14">
            <span className="label">Marketplace</span>
            <h1 className="display mt-3 text-4xl md:text-5xl leading-[1.04] text-ink">
              <span className="nums text-ink">{sorted.length}</span> verified algorithmic
              trader{sorted.length === 1 ? '' : 's'}.
            </h1>
            <p className="mt-5 text-ink-muted max-w-2xl leading-relaxed">
              Every track record below is cryptographically verified — anyone can
              independently re-derive the chain and confirm. Currently-listed traders are
              seeded demos while we onboard real applicants; their profiles are clearly
              marked.
            </p>
          </div>
        </header>

        <section>
          <div className="container-wide py-10">
            <div className="mb-8 flex items-center gap-2 flex-wrap">
              <span className="text-[10px] uppercase tracking-[0.18em] text-ink-subtle font-medium mr-2">
                Sort by
              </span>
              {SORTS.map((s) => (
                <SortPill key={s.key} active={s.key === sort} sortKey={s.key} label={s.label} />
              ))}
            </div>
            {sorted.length === 0 ? (
              <div className="rounded-xl border border-line bg-canvas-card p-12 text-center">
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
