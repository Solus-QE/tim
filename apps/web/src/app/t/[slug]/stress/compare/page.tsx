import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { prisma } from '@/lib/db';
import { compareStress, type StressCompareEntry } from '@/lib/engine';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { DemoSeedBanner } from '@/components/demo-seed-banner';
import { StressCompareChart } from '@/components/stress-compare-chart';
import { Button } from '@/components/ui/button';
import { fmtPct, fmtPctUnsigned } from '@/lib/utils';

type Params = { slug: string };

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<Params>;
}): Promise<Metadata> {
  const { slug } = await params;
  return {
    title: `Stress comparison: ${slug}`,
    description:
      "One trader's behavioral policy played against every market regime, side by side.",
    robots: { index: false },
  };
}

const FLAVOR_BADGES: Record<string, { label: string; cls: string }> = {
  'historical-calibrated': {
    label: 'historical',
    cls: 'border-accent/30 bg-accent/10 text-accent-muted',
  },
  synthetic: { label: 'synthetic', cls: 'border-ink/20 bg-ink/5 text-ink-muted' },
  shock: { label: 'tail event', cls: 'border-danger/30 bg-danger/10 text-danger/90' },
};

function recoveryLabel(recoveryDays: number | null): string {
  if (recoveryDays === null) return 'Never';
  if (recoveryDays === 0) return 'No DD';
  return `${recoveryDays}d`;
}

export default async function StressComparePage({
  params,
}: {
  params: Promise<Params>;
}) {
  const { slug } = await params;

  const trader = await prisma.traderProfile.findUnique({
    where: { publicSlug: slug },
  });
  if (!trader) notFound();

  let compare: Awaited<ReturnType<typeof compareStress>> | null = null;
  let error: string | null = null;
  try {
    compare = await compareStress({ traderSlug: slug });
  } catch (err) {
    error = err instanceof Error ? err.message : 'engine unavailable';
  }

  // Best → worst by policy return makes the matrix scannable top-down.
  const ranked: StressCompareEntry[] = compare
    ? [...compare.regimes].sort((a, b) => b.total_return - a.total_return)
    : [];

  return (
    <>
      <SiteHeader />
      <main id="main" className="flex-1">
        {trader.isDemoSeed && <DemoSeedBanner />}
        <header className="relative overflow-hidden border-b border-line">
          <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-72 bg-hero-wash" aria-hidden />
          <div className="container-wide pt-14 pb-10 md:pt-16 md:pb-12">
            <Link
              href={`/t/${slug}/stress` as `/t/${string}/stress`}
              className="text-sm font-medium text-ink-muted transition-colors hover:text-brand"
            >
              ← Back to stress test
            </Link>
            <h1 className="display mt-4 text-4xl font-bold leading-[1.1] text-ink md:text-5xl">
              Every regime, side by side.
            </h1>
            <p className="mt-5 text-ink-muted max-w-2xl leading-relaxed">
              The same behavioral policy, derived from {trader.displayName}&apos;s
              verified chain, played against every market regime in the library.
              Curves are aligned on <em>scenario progress</em> rather than calendar
              days, so a long secular bull and a one-day crash sit on the same axis
              and you can read where the strategy holds and where it breaks.
            </p>
            <p className="mt-3 text-xs text-ink-subtle italic max-w-2xl leading-relaxed">
              One deterministic path per regime. Behavioral simulation, not a
              forecast and not investment advice.
            </p>
          </div>
        </header>

        {error ? (
          <section className="border-b border-line">
            <div className="container-wide py-8">
              <div className="rounded-xl border border-danger/30 bg-danger/5 p-4 text-sm">
                <p className="font-semibold text-danger">Comparison unavailable</p>
                <p className="mt-1 text-ink-muted">{error}</p>
              </div>
            </div>
          </section>
        ) : compare && ranked.length > 0 ? (
          <>
            {/* Overlay chart */}
            <section className="border-b border-line">
              <div className="container-wide py-10">
                <div className="flex items-baseline justify-between gap-3 pb-5 flex-wrap">
                  <h2 className="display text-2xl font-bold tracking-tight text-ink">
                    Policy return across {ranked.length} regimes
                  </h2>
                  <p className="text-sm text-ink-subtle">
                    starting equity{' '}
                    <span className="nums text-ink-muted">
                      ${compare.sim_start_equity.toLocaleString()}
                    </span>{' '}
                    · actual record{' '}
                    <span
                      className={
                        'nums ' +
                        (compare.trader_actual_total_return >= 0
                          ? 'text-success'
                          : 'text-danger')
                      }
                    >
                      {fmtPct(compare.trader_actual_total_return)}
                    </span>
                  </p>
                </div>
                <div className="rounded-xl border border-line bg-canvas-card p-3 md:p-4">
                  <StressCompareChart
                    series={ranked.map((r) => ({
                      regime_id: r.regime_id,
                      name: r.name,
                      flavor: r.flavor,
                      equity_curve: r.equity_curve,
                    }))}
                    actual={compare.trader_actual_curve}
                    startingEquity={compare.sim_start_equity}
                  />
                </div>
              </div>
            </section>

            {/* Comparison matrix */}
            <section className="border-b border-line">
              <div className="container-wide py-10">
                <h2 className="display text-2xl font-bold tracking-tight text-ink pb-1">
                  The numbers
                </h2>
                <p className="text-sm text-ink-subtle pb-5">
                  Ranked by policy return. Open any regime for the day-by-day causal
                  story, event markers, and the investor lens.
                </p>

                <div className="overflow-hidden rounded-2xl border border-line shadow-soft">
                {/* Header row */}
                <div className="hidden md:grid grid-cols-[2fr_1fr_1fr_1fr_1fr_1.2fr] gap-px bg-line text-[10px] uppercase tracking-[0.16em] text-ink-subtle font-semibold">
                  <HeadCell>Regime</HeadCell>
                  <HeadCell align="right">Return</HeadCell>
                  <HeadCell align="right">Max DD</HeadCell>
                  <HeadCell align="right">Recovery</HeadCell>
                  <HeadCell align="right">Days in DD</HeadCell>
                  <HeadCell align="right">Panel spread</HeadCell>
                </div>

                <div className="grid grid-cols-1 gap-px bg-line md:border-t md:border-line">
                  {ranked.map((r) => (
                    <Link
                      key={r.regime_id}
                      href={
                        `/t/${slug}/stress?regime=${r.regime_id}` as `/t/${string}/stress`
                      }
                      prefetch={false}
                      className="group grid grid-cols-2 gap-x-3 gap-y-1 bg-canvas-card px-4 py-3.5 transition-colors hover:bg-canvas-alt md:grid-cols-[2fr_1fr_1fr_1fr_1fr_1.2fr]"
                    >
                      {/* Regime name + flavor */}
                      <div className="col-span-2 md:col-span-1 flex items-center gap-2 min-w-0">
                        <span className="text-sm text-ink font-medium group-hover:underline truncate">
                          {r.name}
                        </span>
                        <FlavorBadge flavor={r.flavor} />
                      </div>

                      <Cell label="Return">
                        <span className={r.total_return >= 0 ? 'text-success' : 'text-danger'}>
                          {fmtPct(r.total_return)}
                        </span>
                      </Cell>
                      <Cell label="Max DD">
                        <span className="text-danger">
                          {fmtPctUnsigned(r.max_drawdown, 1)}
                        </span>
                      </Cell>
                      <Cell label="Recovery">
                        <span className={r.recovery_days === null ? 'text-danger' : 'text-ink'}>
                          {recoveryLabel(r.recovery_days)}
                        </span>
                      </Cell>
                      <Cell label="Days in DD">
                        <span className="text-ink-muted">{r.days_in_drawdown}</span>
                      </Cell>
                      <Cell label="Panel spread">
                        <span className="inline-flex items-center gap-2 justify-end">
                          <span className="hidden sm:inline-block h-1 w-10 bg-line rounded-full overflow-hidden align-middle">
                            <span
                              className="block h-full bg-ink/70"
                              style={{ width: `${r.panel_diversity}%` }}
                            />
                          </span>
                          <span className="text-ink-muted">{r.panel_diversity}/100</span>
                        </span>
                      </Cell>
                    </Link>
                  ))}
                </div>
                </div>
                <p className="mt-3 text-xs text-ink-subtle">
                  Panel spread is how much the four investor archetypes disagree on a
                  regime. High spread means your own risk tolerance is the tiebreaker.
                </p>
              </div>
            </section>
          </>
        ) : (
          <section className="border-b border-line">
            <div className="container-wide py-8">
              <p className="text-ink-muted text-sm">No regimes available to compare.</p>
            </div>
          </section>
        )}

        <section>
          <div className="container-wide py-10 flex flex-wrap gap-3">
            <Button asChild variant="outline" size="sm">
              <Link href={`/t/${slug}/stress` as `/t/${string}/stress`}>
                ← Single-regime view
              </Link>
            </Button>
            <Button asChild variant="ghost" size="sm">
              <Link href={`/t/${slug}`}>Back to profile</Link>
            </Button>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}

function HeadCell({
  children,
  align,
}: {
  children: React.ReactNode;
  align?: 'right';
}) {
  return (
    <div className={`bg-canvas-alt px-4 py-2.5 ${align === 'right' ? 'text-right' : ''}`}>
      {children}
    </div>
  );
}

/** Mobile shows an inline label; md+ relies on the header row. */
function Cell({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between md:justify-end gap-2 text-sm nums tabular-nums">
      <span className="md:hidden text-[10px] uppercase tracking-[0.12em] text-ink-subtle font-medium">
        {label}
      </span>
      {children}
    </div>
  );
}

function FlavorBadge({ flavor }: { flavor: string }) {
  const f = FLAVOR_BADGES[flavor] ?? FLAVOR_BADGES.synthetic!;
  return (
    <span
      className={`shrink-0 inline-block text-[9px] uppercase tracking-wider px-1.5 py-0.5 border rounded ${f.cls}`}
    >
      {f.label}
    </span>
  );
}
