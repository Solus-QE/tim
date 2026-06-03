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
            <p className="kicker mb-5">marketplace // verified track records</p>
            <h1 className="display text-3xl md:text-[2.5rem] leading-[1.1] text-ink">
              <span className="nums text-ink">{sorted.length}</span> verified algorithmic
              trader{sorted.length === 1 ? '' : 's'}
              {anyFiltered && (
                <span className="text-ink-subtle text-2xl font-normal ml-3 nums">
                  / {traders.length}
                </span>
              )}
              .
            </h1>
            <p className="mt-5 text-ink-muted max-w-2xl leading-relaxed">
              Every track record below is verified — you can re-derive the chain
              yourself and check it. The traders listed now are seeded demos while real
              applicants onboard, and each one is marked as a demo.
            </p>
          </div>
        </header>

        <section>
          <div className="container-wide py-10">
            {/* Filter bar — uses GET form so URL drives state, no client JS needed. */}
            <form
              method="get"
              action="/marketplace"
              className="mb-8 grid gap-3 sm:grid-cols-2 md:grid-cols-[1.4fr_repeat(3,_0.6fr)_auto] items-end border-b border-line pb-6"
            >
              {/* Preserve sort across filter submits. */}
              <input type="hidden" name="sort" value={sort} />
              <FilterField label="Search">
                <input
                  type="text"
                  name="q"
                  defaultValue={query}
                  maxLength={80}
                  placeholder="name or bio"
                  className="h-9 w-full border-b border-line bg-transparent px-1 text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:border-ink"
                />
              </FilterField>
              <FilterField label="Min return %">
                <input
                  type="number"
                  name="minReturn"
                  defaultValue={params.minReturn ?? ''}
                  step="1"
                  placeholder="e.g. 10"
                  className="h-9 w-full border-b border-line bg-transparent px-1 text-sm text-ink nums placeholder:text-ink-subtle focus:outline-none focus:border-ink"
                />
              </FilterField>
              <FilterField label="Min Sharpe">
                <input
                  type="number"
                  name="minSharpe"
                  defaultValue={params.minSharpe ?? ''}
                  step="0.1"
                  placeholder="e.g. 1.5"
                  className="h-9 w-full border-b border-line bg-transparent px-1 text-sm text-ink nums placeholder:text-ink-subtle focus:outline-none focus:border-ink"
                />
              </FilterField>
              <FilterField label="Max DD %">
                <input
                  type="number"
                  name="maxDD"
                  defaultValue={params.maxDD ?? ''}
                  step="1"
                  placeholder="e.g. 15"
                  className="h-9 w-full border-b border-line bg-transparent px-1 text-sm text-ink nums placeholder:text-ink-subtle focus:outline-none focus:border-ink"
                />
              </FilterField>
              <div className="flex items-center gap-3 justify-end pb-1">
                <label className="flex items-center gap-2 text-xs text-ink-muted whitespace-nowrap">
                  <input
                    type="checkbox"
                    name="hideDemo"
                    value="1"
                    defaultChecked={params.hideDemo === '1'}
                    className="h-3.5 w-3.5 accent-ink"
                  />
                  Hide demo
                </label>
                <button
                  type="submit"
                  className="h-9 px-3 font-mono text-xs uppercase tracking-wider border border-line-strong text-ink hover:bg-ink/[0.04] transition-colors"
                >
                  Apply
                </button>
                {anyFiltered && (
                  <Link
                    href="/marketplace"
                    className="text-xs text-ink-subtle hover:text-ink underline underline-offset-4 decoration-line"
                  >
                    Reset
                  </Link>
                )}
              </div>
            </form>

            <div className="mb-10 flex items-center gap-1 flex-wrap text-sm">
              <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink-subtle mr-3">sort_by</span>
              {SORTS.map((s) => (
                <SortPill
                  key={s.key}
                  active={s.key === sort}
                  sortKey={s.key}
                  label={s.label}
                  baseQs={baseQs}
                />
              ))}
            </div>
            {sorted.length === 0 ? (
              <div className="border border-line p-12 text-center">
                <p className="text-ink-muted">
                  {anyFiltered
                    ? 'No verified traders match those filters.'
                    : 'No verified traders yet. Check back soon.'}
                </p>
                {anyFiltered && (
                  <Link
                    href="/marketplace"
                    className="mt-3 inline-block text-sm text-accent hover:underline"
                  >
                    Clear filters
                  </Link>
                )}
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

function FilterField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-subtle font-medium">
        {label}
      </span>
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
      // typedRoutes doesn't know about query strings; cast to silence it.
      // The base path is a real static route so this is safe.
      href={href as unknown as `/marketplace`}
      className={
        'px-3 py-1.5 font-mono text-[13px] transition-colors border-b ' +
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
