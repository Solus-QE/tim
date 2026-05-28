import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { prisma } from '@/lib/db';
import { listStressRegimes, runStress, type StressRegime } from '@/lib/engine';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { StressChart } from '@/components/stress-chart';
import { Button } from '@/components/ui/button';
import { fmtPct, fmtPctUnsigned } from '@/lib/utils';

type Params = { slug: string };
type SearchParams = Promise<{ regime?: string }>;

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<Params>;
}): Promise<Metadata> {
  const { slug } = await params;
  return {
    title: `Stress test — ${slug}`,
    description:
      'Single-path behavioral stress test of a verified trader\'s strategy across market regimes.',
    robots: { index: false },
  };
}

const FLAVOR_BADGES: Record<string, { label: string; cls: string }> = {
  'historical-calibrated': {
    label: 'historical',
    cls: 'border-accent/30 bg-accent/10 text-accent',
  },
  synthetic: {
    label: 'synthetic',
    cls: 'border-ink/20 bg-ink/5 text-ink-muted',
  },
  shock: {
    label: 'tail event',
    cls: 'border-danger/30 bg-danger/10 text-danger/90',
  },
};

export default async function StressPage({
  params,
  searchParams,
}: {
  params: Promise<Params>;
  searchParams: SearchParams;
}) {
  const { slug } = await params;
  const { regime: regimeParam } = await searchParams;

  const trader = await prisma.traderProfile.findUnique({
    where: { publicSlug: slug },
  });
  if (!trader) notFound();

  let regimes: StressRegime[] = [];
  let regimesError: string | null = null;
  try {
    regimes = await listStressRegimes();
  } catch (err) {
    regimesError = err instanceof Error ? err.message : 'engine unavailable';
  }
  const activeRegime =
    regimes.find((r) => r.id === regimeParam) ?? regimes[0] ?? null;

  let runResult: Awaited<ReturnType<typeof runStress>> | null = null;
  let runError: string | null = null;
  if (activeRegime) {
    try {
      runResult = await runStress({
        traderSlug: slug,
        regimeId: activeRegime.id,
      });
    } catch (err) {
      runError = err instanceof Error ? err.message : 'engine unavailable';
    }
  }

  // Pull the most interesting events for the sidebar narrative. Cap at 6;
  // the full list is in the report (and surfaces as marker dots on the chart).
  const featureEvents = runResult
    ? pickFeatureEvents(runResult.results.events)
    : [];

  return (
    <>
      <SiteHeader />
      <main className="flex-1">
        <header className="border-b border-line">
          <div className="container-wide pt-14 pb-10 md:pt-16 md:pb-12">
            <Link
              href={`/t/${slug}`}
              className="text-sm text-ink-muted hover:text-ink transition-colors"
            >
              ← Back to {trader.displayName}
            </Link>
            <h1 className="display text-4xl md:text-5xl leading-[1.04] text-ink mt-4">
              Stress test.
            </h1>
            <p className="mt-5 text-ink-muted max-w-2xl leading-relaxed">
              The verified track record answers <em>what did happen</em>. This page
              answers <em>what would happen</em>: a behavioral policy derived from
              this trader&apos;s chain, played day-by-day against market regimes
              they haven&apos;t traded through. One deterministic path per regime
              — no Monte Carlo, no distribution, no fan chart. Single causal
              story you can audit.
            </p>
            <p className="mt-3 text-xs text-ink-subtle italic max-w-2xl leading-relaxed">
              Edge degrades in regimes the strategy didn&apos;t train on, slippage
              widens with vol, and the policy sits out under drawdown — the
              standard failures of real trading reflected back at simulation
              speed. Behavioral simulation, not investment advice.
            </p>
          </div>
        </header>

        {regimesError ? (
          <ErrorPanel title="Stress engine unavailable" detail={regimesError} />
        ) : regimes.length === 0 ? (
          <Panel>
            <p className="text-ink-muted text-sm">No regimes available.</p>
          </Panel>
        ) : (
          <section className="border-b border-line">
            <div className="container-wide py-6">
              <div className="flex items-center gap-1 flex-wrap text-sm">
                <span className="text-ink-subtle italic mr-3">Regime</span>
                {regimes.map((r) => {
                  const flavor = FLAVOR_BADGES[r.flavor] ?? FLAVOR_BADGES.synthetic!;
                  return (
                    <Link
                      key={r.id}
                      href={`/t/${slug}/stress?regime=${r.id}` as `/t/${string}/stress`}
                      prefetch={false}
                      className={
                        'inline-flex items-center gap-2 px-3 py-1.5 transition-colors border-b ' +
                        (activeRegime?.id === r.id
                          ? 'border-ink text-ink font-medium'
                          : 'border-transparent text-ink-muted hover:text-ink')
                      }
                    >
                      <span>{r.name}</span>
                      <span
                        className={`inline-block text-[9px] uppercase tracking-wider px-1 py-0.5 border rounded ${flavor.cls}`}
                      >
                        {flavor.label}
                      </span>
                    </Link>
                  );
                })}
              </div>
              {activeRegime && (
                <p className="mt-3 text-sm text-ink-muted max-w-3xl leading-relaxed">
                  {activeRegime.description}
                </p>
              )}
            </div>
          </section>
        )}

        {runError && <ErrorPanel title="Simulation failed" detail={runError} />}

        {runResult && (
          <>
            <section className="border-b border-line">
              <div className="container-wide py-10">
                <div className="grid gap-10 lg:grid-cols-[1.7fr_1fr]">
                  {/* Chart panel */}
                  <div>
                    <div className="flex items-baseline justify-between gap-3 pb-4 flex-wrap">
                      <div>
                        <h2 className="text-lg font-medium tracking-tight text-ink">
                          Policy under {activeRegime?.name}
                        </h2>
                        <p className="text-sm text-ink-subtle mt-1">
                          <span className="nums text-ink-muted">
                            {runResult.results.days}
                          </span>{' '}
                          trading days · starting equity{' '}
                          <span className="nums text-ink-muted">$100,000</span>
                          {runResult.cached && (
                            <>
                              {' '}·{' '}
                              <span className="text-ink-subtle italic">
                                cached
                              </span>
                            </>
                          )}
                        </p>
                      </div>
                      <p className="text-xs text-ink-subtle text-right">
                        Solid line: simulated policy
                        <br />
                        Dashed: trader&apos;s actual record (rescaled)
                      </p>
                    </div>
                    <div className="text-ink">
                      <StressChart
                        simulated={runResult.results.equity_curve}
                        actual={runResult.trader_actual_curve}
                        drawdown={runResult.results.drawdown_curve}
                        notional={runResult.results.notional_curve}
                        events={runResult.results.events}
                        startingEquity={100_000}
                        flavor={runResult.results.path_summary.flavor}
                      />
                    </div>
                    <div className="mt-3 text-xs text-ink-subtle flex items-center gap-x-5 gap-y-2 flex-wrap">
                      <EventLegend kind="entry" label="Entry" />
                      <EventLegend kind="stop_loss_hit" label="Stop hit" />
                      <EventLegend kind="sit_out_start" label="Sit out" />
                      <EventLegend kind="vol_regime_change" label="Vol shift" />
                      <EventLegend kind="annotation" label="Path event" />
                      <EventLegend kind="peak_equity" label="Peak" />
                      <EventLegend kind="trough_equity" label="Trough" />
                    </div>
                  </div>

                  {/* Metrics grid */}
                  <div className="grid grid-cols-2 gap-px bg-line border border-line content-start">
                    <Metric
                      label="Policy return"
                      value={fmtPct(runResult.results.total_return)}
                      tone={runResult.results.total_return >= 0 ? 'positive' : 'negative'}
                      large
                    />
                    <Metric
                      label="Actual return"
                      value={fmtPct(runResult.trader_actual_total_return)}
                      tone={runResult.trader_actual_total_return >= 0 ? 'positive' : 'negative'}
                      large
                    />
                    <Metric
                      label="Max drawdown"
                      value={fmtPctUnsigned(runResult.results.max_drawdown, 1)}
                      tone="negative"
                    />
                    <Metric
                      label="Days in drawdown"
                      value={`${runResult.results.days_in_drawdown}`}
                    />
                    <Metric
                      label="Recovery"
                      value={
                        runResult.results.recovery_days === null
                          ? 'Never'
                          : runResult.results.recovery_days === 0
                            ? 'No DD'
                            : `${runResult.results.recovery_days}d`
                      }
                      tone={
                        runResult.results.recovery_days === null
                          ? 'negative'
                          : undefined
                      }
                    />
                    <Metric
                      label="Sit-out days"
                      value={`${runResult.results.sit_out_days}`}
                    />
                    <Metric
                      label="Entries"
                      value={`${runResult.results.entry_count}`}
                    />
                    <Metric
                      label="Exits"
                      value={`${runResult.results.exit_count}`}
                    />
                  </div>
                </div>
              </div>
            </section>

            {/* Causal narrative + feature events */}
            <section className="border-b border-line">
              <div className="container-wide py-12">
                <div className="grid gap-12 md:grid-cols-12">
                  <div className="md:col-span-4">
                    <h2 className="text-lg font-medium tracking-tight text-ink">
                      What happened
                    </h2>
                    <p className="mt-2 text-sm text-ink-subtle leading-relaxed">
                      Composed deterministically from the policy decisions. The
                      same input always yields the same paragraph — no LLM,
                      cached forever.
                    </p>
                  </div>
                  <div className="md:col-span-8 space-y-5">
                    <p className="text-ink leading-relaxed text-[15px]">
                      {runResult.narrative}
                    </p>

                    {featureEvents.length > 0 && (
                      <div className="border-l border-line pl-5 space-y-3">
                        <p className="text-xs uppercase tracking-wider text-ink-subtle font-medium">
                          Key decisions
                        </p>
                        <ul className="space-y-2 text-sm">
                          {featureEvents.map((e, i) => (
                            <li key={i} className="flex items-start gap-3">
                              <span className="nums text-ink-subtle text-xs pt-0.5 w-12 shrink-0">
                                Day {e.day}
                              </span>
                              <span className="text-ink-muted leading-relaxed">
                                {e.reason}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    <div className="rounded-md border border-warn/30 bg-warn/5 p-3.5 text-xs text-warn/90 leading-relaxed">
                      <strong className="text-warn">Important:</strong> Single
                      deterministic path. The policy is rules-derived from
                      observed behavior, not the trader&apos;s actual algorithm.
                      Past performance does not guarantee future results.
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Policy thresholds — for the curious */}
            <section className="border-b border-line">
              <div className="container-wide py-12">
                <div className="grid gap-12 md:grid-cols-12">
                  <div className="md:col-span-4">
                    <h2 className="text-lg font-medium tracking-tight text-ink">
                      Policy thresholds
                    </h2>
                    <p className="mt-2 text-sm text-ink-subtle leading-relaxed">
                      The rules-of-thumb derived from this trader&apos;s
                      chain. The simulator runs these decisions day-by-day.
                    </p>
                  </div>
                  <div className="md:col-span-8 grid grid-cols-2 sm:grid-cols-3 gap-px bg-line border border-line">
                    <PolicyMetric
                      label="Base notional"
                      value={`${(runResult.results.policy_summary.base_notional_pct! * 100).toFixed(0)}%`}
                      sub="of equity per position"
                    />
                    <PolicyMetric
                      label="Active days"
                      value={`${(runResult.results.policy_summary.activity_rate! * 100).toFixed(0)}%`}
                      sub="of trading days"
                    />
                    <PolicyMetric
                      label="Hold target"
                      value={`${runResult.results.policy_summary.target_hold_days!.toFixed(1)}d`}
                      sub="median position"
                    />
                    <PolicyMetric
                      label="Profit target"
                      value={`+${(runResult.results.policy_summary.profit_target_pct! * 100).toFixed(1)}%`}
                      sub="exit on gain"
                    />
                    <PolicyMetric
                      label="Stop loss"
                      value={`-${(runResult.results.policy_summary.stop_loss_pct! * 100).toFixed(1)}%`}
                      sub="exit on loss"
                    />
                    <PolicyMetric
                      label="Market beta"
                      value={runResult.results.policy_summary.beta!.toFixed(2)}
                      sub="exposure to regime"
                    />
                  </div>
                </div>
              </div>
            </section>
          </>
        )}

        <section>
          <div className="container-wide py-10">
            <Button asChild variant="outline" size="sm">
              <Link href={`/t/${slug}`}>← Back to profile</Link>
            </Button>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}

/** Pick the most informative events for the sidebar. */
function pickFeatureEvents(events: { day: number; kind: string; reason: string }[]) {
  // Always include path annotations + peaks/troughs + the first stop hit +
  // the first sit-out + first vol regime change. Order by day.
  const seen = new Set<string>();
  const picked: { day: number; kind: string; reason: string }[] = [];
  for (const e of events) {
    const tag = e.kind;
    const isAnnotation = tag === 'annotation';
    const isPeakTrough = tag === 'peak_equity' || tag === 'trough_equity';
    const firstOf = !seen.has(tag);
    if (isAnnotation || isPeakTrough || (firstOf && (tag === 'stop_loss_hit' || tag === 'sit_out_start' || tag === 'vol_regime_change'))) {
      picked.push(e);
      seen.add(tag);
    }
    if (picked.length >= 6) break;
  }
  picked.sort((a, b) => a.day - b.day);
  return picked;
}

function Metric({
  label,
  value,
  tone,
  large,
}: {
  label: string;
  value: string;
  tone?: 'positive' | 'negative';
  large?: boolean;
}) {
  const cls =
    tone === 'positive' ? 'text-success' : tone === 'negative' ? 'text-danger' : 'text-ink';
  return (
    <div className="bg-canvas px-4 py-4">
      <p className="text-[10px] uppercase tracking-[0.16em] text-ink-subtle font-medium">
        {label}
      </p>
      <p
        className={`mt-2 ${large ? 'text-xl' : 'text-lg'} nums tracking-tight font-medium leading-none ${cls}`}
      >
        {value}
      </p>
    </div>
  );
}

function PolicyMetric({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  sub: string;
}) {
  return (
    <div className="bg-canvas px-4 py-4">
      <p className="text-[10px] uppercase tracking-[0.16em] text-ink-subtle font-medium">
        {label}
      </p>
      <p className="mt-2 text-base nums tracking-tight font-medium leading-none text-ink">
        {value}
      </p>
      <p className="mt-1 text-[11px] text-ink-subtle">{sub}</p>
    </div>
  );
}

function EventLegend({ kind, label }: { kind: string; label: string }) {
  const styles: Record<string, string> = {
    entry: 'bg-success/70',
    stop_loss_hit: 'bg-danger/80',
    sit_out_start: 'bg-warn/70',
    vol_regime_change: 'bg-purple-500/60',
    annotation: 'bg-accent/80',
    peak_equity: 'bg-success',
    trough_equity: 'bg-danger',
  };
  const cls = styles[kind] ?? 'bg-ink/40';
  return (
    <span className="inline-flex items-center gap-1.5">
      <span aria-hidden className={`inline-block h-2 w-2 rounded-full ${cls}`} />
      {label}
    </span>
  );
}

function Panel({ children }: { children: React.ReactNode }) {
  return (
    <section className="border-b border-line">
      <div className="container-wide py-8">{children}</div>
    </section>
  );
}

function ErrorPanel({ title, detail }: { title: string; detail: string }) {
  return (
    <Panel>
      <div className="rounded-md border border-danger/30 bg-danger/5 p-4 text-sm">
        <p className="font-semibold text-danger">{title}</p>
        <p className="mt-1 text-ink-muted">{detail}</p>
      </div>
    </Panel>
  );
}
