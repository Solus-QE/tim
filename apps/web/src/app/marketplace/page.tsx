import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { TraderCard } from '@/components/trader-card';
import {
  filterTraders,
  loadVerifiedTraderCards,
  sortTraders,
  type SortKey,
  type TraderFilters,
} from '@/lib/traders';

export const metadata: Metadata = {
  title: 'Marketplace — Verified algorithmic traders',
  description:
    'Browse cryptographically verified algorithmic trading track records on Sisul. All trades hash-chained and tamper-evident.',
};

const SORTS: { key: SortKey; label: string }[] = [
  { key: 'return', label: 'Total return' },
  { key: 'sharpe', label: 'Sharpe ratio' },
  { key: 'drawdown', label: 'Lowest drawdown' },
  { key: 'name', label: 'Name' },
];

type SearchParams = Promise<{
  sort?: string;
  q?: string;
  minReturn?: string;
  minSharpe?: string;
  maxDD?: string;
  hideDemo?: string;
}>;

function asSortKey(value: string | undefined): SortKey {
  if (value === 'sharpe' || value === 'drawdown' || value === 'name' || value === 'return') {
    return value;
  }
  return 'return';
}

function asFraction(value: string | undefined): number | undefined {
  if (value === undefined || value === '') return undefined;
  // Inputs come in as percentages (e.g. "15" for 15%). Convert to fraction.
  const n = Number(value);
  if (!Number.isFinite(n)) return undefined;
  return n / 100;
}

export default async function MarketplacePage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const params = await searchParams;
  const sort = asSortKey(params.sort);
  const query = (params.q ?? '').slice(0, 80);
  const filters: TraderFilters = {
    query,
    minReturn: asFraction(params.minReturn),
    minSharpe: params.minSharpe ? Number(params.minSharpe) : undefined,
    maxDrawdown: asFraction(params.maxDD),
    hideDemo: params.hideDemo === '1',
  };

  const traders = await loadVerifiedTraderCards();
  const filtered = filterTraders(traders, filters);
  const sorted = sortTraders(filtered, sort);

  // Preserve query+filters when rendering sort pills.
  const baseQs = new URLSearchParams();
  if (query) baseQs.set('q', query);
  if (params.minReturn) baseQs.set('minReturn', params.minReturn);
  if (params.minSharpe) baseQs.set('minSharpe', params.minSharpe);
  if (params.maxDD) baseQs.set('maxDD', params.maxDD);
  if (params.hideDemo === '1') baseQs.set('hideDemo', '1');

  const anyFiltered = traders.length !== filtered.length;

  return (
    <>
      <SiteHeader />
      <main className="flex-1">
        <header className="border-b border-line">
          <div className="container-wide pt-16 pb-12 md:pt-20 md:pb-14">
            <p className="kicker mb-4">Marketplace</p>
            <h1 className="display text-4xl leading-[1.05] text-ink md:text-5xl">
              <span className="nums">{sorted.length}</span> verified algorithmic
              trader{sorted.length === 1 ? '' : 's'}
              {anyFiltered && (
                <span className="nums ml-3 text-2xl font-medium text-ink-subtle">
                  / {traders.length}
                </span>
              )}
            </h1>
            <p className="mt-5 max-w-2xl text-lg leading-relaxed text-ink-muted">
              Every track record below is verified — you can re-derive the chain
              yourself and check it. The traders listed now are seeded demos while
              real applicants onboard, and each one is marked as a demo.
            </p>
          </div>
        </header>

        <section className="container-wide py-10">
          {/* Filter bar — GET form so the URL drives state, no client JS. */}
          <form
            method="get"
            action="/marketplace"
            className="mb-8 grid items-end gap-4 rounded-sm border border-line bg-canvas-card p-5 sm:grid-cols-2 md:grid-cols-[1.4fr_repeat(3,_0.6fr)_auto]"
          >
            <input type="hidden" name="sort" value={sort} />
            <FilterField label="Search">
              <input
                type="text"
                name="q"
                defaultValue={query}
                maxLength={80}
                placeholder="name or bio"
                className="h-10 w-full rounded-sm border border-line-strong bg-canvas px-3 text-sm text-ink placeholder:text-ink-subtle outline-none transition-colors focus:border-ink focus:ring-2 focus:ring-ink/15"
              />
            </FilterField>
            <FilterField label="Min return %">
              <input
                type="number"
                name="minReturn"
                defaultValue={params.minReturn ?? ''}
                step="1"
                placeholder="10"
                className="nums h-10 w-full rounded-sm border border-line-strong bg-canvas px-3 text-sm text-ink placeholder:text-ink-subtle outline-none transition-colors focus:border-ink focus:ring-2 focus:ring-ink/15"
              />
            </FilterField>
            <FilterField label="Min Sharpe">
              <input
                type="number"
                name="minSharpe"
                defaultValue={params.minSharpe ?? ''}
                step="0.1"
                placeholder="1.5"
                className="nums h-10 w-full rounded-sm border border-line-strong bg-canvas px-3 text-sm text-ink placeholder:text-ink-subtle outline-none transition-colors focus:border-ink focus:ring-2 focus:ring-ink/15"
              />
            </FilterField>
            <FilterField label="Max DD %">
              <input
                type="number"
                name="maxDD"
                defaultValue={params.maxDD ?? ''}
                step="1"
                placeholder="15"
                className="nums h-10 w-full rounded-sm border border-line-strong bg-canvas px-3 text-sm text-ink placeholder:text-ink-subtle outline-none transition-colors focus:border-ink focus:ring-2 focus:ring-ink/15"
              />
            </FilterField>
            <div className="flex items-center justify-end gap-3 pb-0.5">
              <label className="flex items-center gap-2 whitespace-nowrap text-xs text-ink-muted">
                <input
                  type="checkbox"
                  name="hideDemo"
                  value="1"
                  defaultChecked={params.hideDemo === '1'}
                  className="h-4 w-4 rounded accent-brand"
                />
                Hide demo
              </label>
              <button
                type="submit"
                className="h-10 rounded-sm bg-ink px-5 text-sm font-semibold text-canvas transition-colors hover:bg-ink/85"
              >
                Apply
              </button>
            </div>
          </form>

          <div className="mb-10 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
            <span className="label mr-1">Sort by</span>
            {SORTS.map((s) => (
              <SortPill
                key={s.key}
                active={s.key === sort}
                sortKey={s.key}
                label={s.label}
                baseQs={baseQs}
              />
            ))}
            {anyFiltered && (
              <Link
                href="/marketplace"
                className="ml-1 text-xs font-medium text-ink-subtle underline underline-offset-4 hover:text-ink"
              >
                Reset filters
              </Link>
            )}
          </div>

          {sorted.length === 0 ? (
            <div className="rounded-sm border border-line bg-canvas-card p-12 text-center">
              <p className="text-ink-muted">
                {anyFiltered
                  ? 'No verified traders match those filters.'
                  : 'No verified traders yet. Check back soon.'}
              </p>
              {anyFiltered && (
                <Link
                  href="/marketplace"
                  className="mt-3 inline-block text-sm font-semibold text-brand hover:underline"
                >
                  Clear filters
                </Link>
              )}
            </div>
          ) : (
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {sorted.map((t) => (
                <TraderCard key={t.publicSlug} trader={t} />
              ))}
            </div>
          )}
        </section>
      </main>
      <SiteFooter />
    </>
  );
}

function FilterField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="label">{label}</span>
      {children}
    </label>
  );
}

function SortPill({
  active,
  sortKey,
  label,
  baseQs,
}: {
  active: boolean;
  sortKey: SortKey;
  label: string;
  baseQs: URLSearchParams;
}) {
  const qs = new URLSearchParams(baseQs);
  qs.set('sort', sortKey);
  const href = `/marketplace?${qs.toString()}`;
  return (
    <Link
      href={href as unknown as `/marketplace`}
      className={
        'border-b-2 pb-1 text-[13px] font-medium transition-colors ' +
        (active
          ? 'border-ink text-ink'
          : 'border-transparent text-ink-muted hover:text-ink')
      }
      prefetch={false}
    >
      {label}
    </Link>
  );
}
