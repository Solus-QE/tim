import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { fmtPct, fmtPctUnsigned, fmtRatio } from '@/lib/utils';
import {
  filterTraders,
  loadVerifiedTraderCards,
  sortTraders,
  type SortKey,
  type TraderFilters,
} from '@/lib/traders';
import type { TraderCardData } from '@/components/trader-card';

export const metadata: Metadata = {
  title: 'Marketplace: verified algorithmic traders',
  description:
    'Browse cryptographically verified algorithmic trading track records on Sisul. All trades hash-chained and tamper-evident.',
};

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

  // Preserve query+filters when rendering sortable column headers.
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
      <main id="main" className="flex-1">
        <header className="border-b border-line">
          <div className="container-wide pt-16 pb-12 md:pt-20 md:pb-14">
            <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-6">
              <div>
                <p className="kicker rise mb-4" style={{ animationDelay: '40ms' }}>
                  Marketplace
                </p>
                <h1
                  className="display rise text-4xl leading-[1.05] text-ink md:text-5xl"
                  style={{ animationDelay: '120ms' }}
                >
                  <span className="nums">{sorted.length}</span> verified algorithmic
                  trader{sorted.length === 1 ? '' : 's'}
                  {anyFiltered && (
                    <span className="nums ml-3 text-2xl font-medium text-ink-subtle">
                      / {traders.length}
                    </span>
                  )}
                </h1>
                <p
                  className="rise mt-5 max-w-2xl text-lg leading-relaxed text-ink-muted"
                  style={{ animationDelay: '220ms' }}
                >
                  Every track record below is verified. You can re-derive the chain
                  yourself and check it. The traders listed now are seeded demos while
                  real applicants onboard, and each one is marked as a demo.
                </p>
              </div>
              <p
                className="nums rise hidden text-right text-[11px] leading-relaxed tracking-tight text-ink-subtle md:block"
                style={{ animationDelay: '320ms' }}
              >
                every row re-derived from the chain
                <br />
                sort and filters live in the URL
              </p>
            </div>
            <div aria-hidden className="ruler rise mt-10" style={{ animationDelay: '380ms' }} />
          </div>
        </header>

        {/* Toolbar: one quiet hairline band, the URL drives state, no client JS. */}
        <div className="border-b border-line bg-canvas">
          <form
            method="get"
            action="/marketplace"
            className="container-wide flex flex-wrap items-end gap-x-5 gap-y-4 py-5"
          >
            <input type="hidden" name="sort" value={sort} />
            <ToolbarField label="Search" className="min-w-56 flex-1">
              <input
                type="text"
                name="q"
                defaultValue={query}
                maxLength={80}
                placeholder="name or bio"
                className="h-10 w-full rounded-lg border border-line-strong bg-transparent px-3 text-sm text-ink placeholder:text-ink-subtle outline-none transition-colors focus:border-accent focus:ring-2 focus:ring-accent/25"
              />
            </ToolbarField>
            <ToolbarField label="Min return %" className="w-28">
              <input
                type="number"
                name="minReturn"
                defaultValue={params.minReturn ?? ''}
                step="1"
                placeholder="10"
                className="nums h-10 w-full rounded-lg border border-line-strong bg-transparent px-3 text-sm text-ink placeholder:text-ink-subtle outline-none transition-colors focus:border-accent focus:ring-2 focus:ring-accent/25"
              />
            </ToolbarField>
            <ToolbarField label="Min Sharpe" className="w-28">
              <input
                type="number"
                name="minSharpe"
                defaultValue={params.minSharpe ?? ''}
                step="0.1"
                placeholder="1.5"
                className="nums h-10 w-full rounded-lg border border-line-strong bg-transparent px-3 text-sm text-ink placeholder:text-ink-subtle outline-none transition-colors focus:border-accent focus:ring-2 focus:ring-accent/25"
              />
            </ToolbarField>
            <ToolbarField label="Max DD %" className="w-28">
              <input
                type="number"
                name="maxDD"
                defaultValue={params.maxDD ?? ''}
                step="1"
                placeholder="15"
                className="nums h-10 w-full rounded-lg border border-line-strong bg-transparent px-3 text-sm text-ink placeholder:text-ink-subtle outline-none transition-colors focus:border-accent focus:ring-2 focus:ring-accent/25"
              />
            </ToolbarField>
            <label className="flex h-10 items-center gap-2 whitespace-nowrap text-xs text-ink-muted">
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
              className="h-10 rounded-full bg-accent px-5 text-sm font-semibold text-brand-fg transition-colors hover:bg-accent-hover"
            >
              Apply
            </button>
            {anyFiltered && (
              <Link
                href="/marketplace"
                className="flex h-10 items-center text-xs font-medium text-ink-subtle underline underline-offset-4 hover:text-ink"
              >
                Reset
              </Link>
            )}
          </form>
        </div>

        <section className="container-wide pb-20 pt-2">
          {sorted.length === 0 ? (
            <div className="mt-8 rounded-xl border border-line bg-canvas-card p-12 text-center">
              <p className="text-ink-muted">
                {anyFiltered
                  ? 'No verified traders match those filters.'
                  : 'No verified traders yet. Check back soon.'}
              </p>
              {anyFiltered && (
                <Link
                  href="/marketplace"
                  className="mt-3 inline-block text-sm font-semibold text-accent-muted hover:underline"
                >
                  Clear filters
                </Link>
              )}
            </div>
          ) : (
            <div>
              {/* Column headers double as the sort control. */}
              <div className={'border-b border-line py-3 ' + ROW_GRID}>
                <SortHeader label="Trader" sortKey="name" sort={sort} baseQs={baseQs} />
                <SortHeader
                  label="12-mo return"
                  sortKey="return"
                  sort={sort}
                  baseQs={baseQs}
                  align="right"
                />
                <SortHeader
                  label="Sharpe"
                  sortKey="sharpe"
                  sort={sort}
                  baseQs={baseQs}
                  align="right"
                  className="hidden md:block"
                />
                <SortHeader
                  label="Max DD"
                  sortKey="drawdown"
                  sort={sort}
                  baseQs={baseQs}
                  align="right"
                  className="hidden md:block"
                />
                <span className="label hidden text-right lg:block">Trades</span>
                <span className="label hidden text-right lg:block">Fee</span>
                <span aria-hidden />
              </div>
              <ol className="divide-y divide-line">
                {sorted.map((t, i) => (
                  <TraderLedgerRow key={t.publicSlug} trader={t} index={i} />
                ))}
              </ol>
            </div>
          )}
        </section>
      </main>
      <SiteFooter />
    </>
  );
}

/* Shared row grid so the header and every ledger row stay aligned. */
const ROW_GRID =
  'grid grid-cols-[minmax(0,1fr)_auto_1.25rem] items-center gap-x-4 md:grid-cols-[minmax(0,2.6fr)_1fr_0.7fr_0.7fr_1.25rem] lg:grid-cols-[minmax(0,2.6fr)_1fr_0.7fr_0.7fr_0.7fr_0.5fr_1.25rem]';

function ToolbarField({
  label,
  className = '',
  children,
}: {
  label: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <label className={'flex flex-col gap-1.5 ' + className}>
      <span className="label">{label}</span>
      {children}
    </label>
  );
}

function SortHeader({
  label,
  sortKey,
  sort,
  baseQs,
  align,
  className = '',
}: {
  label: string;
  sortKey: SortKey;
  sort: SortKey;
  baseQs: URLSearchParams;
  align?: 'right';
  className?: string;
}) {
  const qs = new URLSearchParams(baseQs);
  qs.set('sort', sortKey);
  const active = sort === sortKey;
  return (
    <Link
      href={`/marketplace?${qs.toString()}` as unknown as `/marketplace`}
      prefetch={false}
      className={
        'label transition-colors hover:text-ink ' +
        (align === 'right' ? 'text-right ' : '') +
        (active ? '!text-ink ' : '') +
        className
      }
    >
      {label}
      {active && (
        <span aria-hidden className="ml-1">
          ↓
        </span>
      )}
    </Link>
  );
}

function TraderLedgerRow({ trader, index }: { trader: TraderCardData; index: number }) {
  const ret = trader.metrics.totalReturn ?? 0;
  return (
    <li>
      <Link
        href={`/t/${trader.publicSlug}`}
        className={
          'group -mx-3 rounded-lg px-3 py-5 transition-colors hover:bg-canvas-card md:py-6 ' +
          ROW_GRID
        }
      >
        {/* Trader: index, name, status, one line of strategy. */}
        <div className="min-w-0">
          <div className="flex items-baseline gap-3">
            <span className="nums hidden w-7 shrink-0 text-xs text-ink-subtle sm:block">
              {String(index + 1).padStart(2, '0')}
            </span>
            <div className="min-w-0">
              <p className="display truncate text-lg leading-tight text-ink underline-offset-4 group-hover:underline">
                {trader.displayName}
                {trader.isDemoSeed && (
                  <span className="label ml-2 align-middle text-warn">Demo</span>
                )}
              </p>
              <p className="mt-1 flex items-center gap-1.5 text-xs text-ink-subtle">
                <span className="dot rounded-full bg-term-green" aria-hidden />
                Verified · <span className="nums">{trader.metrics.tradeCount.toLocaleString()}</span> trades
              </p>
              <p className="mt-1.5 line-clamp-1 text-sm leading-relaxed text-ink-muted">
                {trader.bio}
              </p>
            </div>
          </div>
        </div>

        <div className="text-right">
          <p
            className={
              'nums text-xl font-semibold leading-none ' +
              (ret >= 0 ? 'text-success' : 'text-danger')
            }
          >
            {fmtPct(trader.metrics.totalReturn)}
          </p>
        </div>

        <p className="nums hidden text-right text-sm font-medium text-ink md:block">
          {fmtRatio(trader.metrics.sharpe)}
        </p>
        <p className="nums hidden text-right text-sm font-medium text-danger md:block">
          {fmtPctUnsigned(trader.metrics.maxDrawdown, 1)}
        </p>
        <p className="nums hidden text-right text-sm text-ink-muted lg:block">
          {trader.metrics.tradeCount.toLocaleString()}
        </p>
        <p className="nums hidden text-right text-sm text-ink-muted lg:block">
          {(trader.performanceFeeShare * 100).toFixed(0)}%
        </p>

        <span
          aria-hidden
          className="justify-self-end text-ink-subtle transition-transform group-hover:translate-x-0.5 group-hover:text-ink"
        >
          →
        </span>
      </Link>
    </li>
  );
}
