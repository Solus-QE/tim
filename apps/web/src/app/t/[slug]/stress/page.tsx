import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { prisma } from '@/lib/db';
import {
  listStressRegimes,
  runStress,
  runCustomStress,
  assessResilience,
  type PersonaVerdict,
  type StressRegime,
  type StressRunResponse,
  type StressResilienceResponse,
} from '@/lib/engine';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { DemoSeedBanner } from '@/components/demo-seed-banner';
import { StressChart } from '@/components/stress-chart';
import { InvestorOverlay } from '@/components/investor-overlay';
import {
  CustomRegimeBuilder,
  type CustomRegimeInitial,
} from '@/components/custom-regime-builder';
import { Button } from '@/components/ui/button';
import { fmtPct, fmtPctUnsigned } from '@/lib/utils';

type Params = { slug: string };
type SearchParams = Promise<{
  regime?: string;
  // Opt-in adversarial resilience panel for the active curated regime.
  resilience?: string;
  // Custom-regime params (?custom=1&mu=&sigma=&days=&shocks=&cname=).
  custom?: string;
  mu?: string;
  sigma?: string;
  days?: string;
  shocks?: string;
  cname?: string;
}>;

/** The render shape both runStress and runCustomStress feed. The engine returns
 *  an identical `results` payload for each, so one set of render blocks serves
 *  both a curated regime and a user-defined one. */
type RenderRun = {
  cached: boolean;
  results: StressRunResponse['results'];
  trader_actual_curve: number[];
  trader_actual_total_return: number;
  narrative: string;
  personas: StressRunResponse['personas'];
};

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<Params>;
}): Promise<Metadata> {
  const { slug } = await params;
  return {
    title: `Stress test: ${slug}`,
    description:
      'Single-path behavioral stress test of a verified trader\'s strategy across market regimes.',
    robots: { index: false },
  };
}

const FLAVOR_BADGES: Record<string, { label: string; cls: string }> = {
  'historical-calibrated': {
    label: 'historical',
    cls: 'border-accent/30 bg-accent/10 text-accent-muted',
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
  const sp = await searchParams;
  const regimeParam = sp.regime;
  const isCustom = sp.custom === '1';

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
  // A curated regime is only "active" when we're not in custom mode.
  const activeRegime = isCustom
    ? null
    : (regimes.find((r) => r.id === regimeParam) ?? regimes[0] ?? null);

  // Parse a custom-regime spec out of the URL when custom mode is on.
  const customSpec = isCustom ? parseCustomSpec(sp) : null;
  const customInitial: CustomRegimeInitial | null = customSpec
    ? {
        muPct: customSpec.mu * 100,
        sigmaPct: customSpec.sigma * 100,
        days: customSpec.days,
        shocks: customSpec.shocks.map((s) => ({ day: s.day, pct: s.magnitude * 100 })),
        name: customSpec.name ?? '',
      }
    : null;

  let runResult: RenderRun | null = null;
  let runError: string | null = null;
  let customMeta: { name: string; description: string } | null = null;

  if (customSpec) {
    try {
      const c = await runCustomStress({
        traderSlug: slug,
        mu: customSpec.mu,
        sigma: customSpec.sigma,
        days: customSpec.days,
        shocks: customSpec.shocks,
        name: customSpec.name,
      });
      runResult = {
        cached: false,
        results: c.results,
        trader_actual_curve: c.trader_actual_curve,
        trader_actual_total_return: c.trader_actual_total_return,
        narrative: c.narrative,
        personas: c.personas,
      };
      customMeta = { name: c.name, description: c.description };
    } catch (err) {
      runError = err instanceof Error ? err.message : 'engine unavailable';
    }
  } else if (activeRegime) {
    try {
      const r = await runStress({ traderSlug: slug, regimeId: activeRegime.id });
      runResult = {
        cached: r.cached,
        results: r.results,
        trader_actual_curve: r.trader_actual_curve,
        trader_actual_total_return: r.trader_actual_total_return,
        narrative: r.narrative,
        personas: r.personas,
      };
    } catch (err) {
      runError = err instanceof Error ? err.message : 'engine unavailable';
    }
  }

  // Heading / overlay label: the custom name, else the curated regime name.
  const displayName = customMeta?.name ?? activeRegime?.name ?? 'this regime';

  // Adversarial resilience (opt-in via ?resilience=1, curated regimes only):
  // a baseline-vs-adversarial run showing how much edge survives a competitor
  // who knows the playbook. Independent of the main run; its own two sims.
  let resilience: StressResilienceResponse | null = null;
  let resilienceError: string | null = null;
  if (!isCustom && activeRegime && sp.resilience === '1' && !trader.adversarialOptOut) {
    try {
      resilience = await assessResilience({ traderSlug: slug, regimeId: activeRegime.id });
    } catch (err) {
      resilienceError = err instanceof Error ? err.message : 'engine unavailable';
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
      <main id="main" className="flex-1">
        {trader.isDemoSeed && <DemoSeedBanner />}
        <header className="relative overflow-hidden border-b border-line">
          <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-72" aria-hidden />
          <div className="container-wide pt-14 pb-10 md:pt-16 md:pb-12">
            <Link
              href={`/t/${slug}`}
              className="text-sm font-medium text-ink-muted transition-colors hover:text-brand"
            >
              ← Back to {trader.displayName}
            </Link>
            <h1 className="display mt-4 text-4xl font-bold leading-[1.1] text-ink md:text-5xl">
              Stress test
            </h1>
            <p className="mt-5 text-ink-muted max-w-2xl leading-relaxed">
              The verified track record answers <em>what did happen</em>. This page
              answers <em>what would happen</em>: a behavioral policy derived from
              this trader&apos;s chain, played day-by-day against market regimes
              they haven&apos;t traded through. One deterministic path per regime,
              with no Monte Carlo, no distribution, and no fan chart. A single causal
              story you can audit.
            </p>
            <p className="mt-3 text-xs text-ink-subtle italic max-w-2xl leading-relaxed">
              Edge degrades in regimes the strategy didn&apos;t train on, slippage
              widens with vol, and the policy sits out under drawdown. These are the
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
            <div className="container-wide py-7">
              <div className="flex items-center justify-between gap-3 mb-3">
                <p className="text-[10px] uppercase tracking-[0.16em] text-ink-subtle font-medium">
                  Regime
                </p>
                <Link
                  href={`/t/${slug}/stress/compare` as `/t/${string}/stress/compare`}
                  className="text-xs text-ink-muted hover:text-ink transition-colors whitespace-nowrap"
                >
                  Compare all regimes →
                </Link>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {regimes.map((r) => {
                  const flavor = FLAVOR_BADGES[r.flavor] ?? FLAVOR_BADGES.synthetic!;
                  const active = activeRegime?.id === r.id;
                  return (
                    <Link
                      key={r.id}
                      href={`/t/${slug}/stress?regime=${r.id}` as `/t/${string}/stress`}
                      prefetch={false}
                      className={
                        'group inline-flex items-center gap-2 px-3 py-1.5 rounded-full border text-sm transition-all ' +
                        (active
                          ? 'border-brand bg-brand/10 text-accent-muted font-semibold shadow-soft'
                          : 'border-line bg-canvas-card text-ink-muted hover:border-ink/20 hover:text-ink hover:bg-canvas-alt')
                      }
                    >
                      <span>{r.name}</span>
                      <span
                        className={`inline-block text-[9px] uppercase tracking-wider px-1.5 py-0.5 border rounded ${flavor.cls}`}
                      >
                        {flavor.label}
                      </span>
                    </Link>
                  );
                })}
              </div>
              {activeRegime && (
                <p className="mt-4 text-sm text-ink-muted max-w-3xl leading-relaxed">
                  {activeRegime.description}
                </p>
              )}
            </div>
          </section>
        )}

        {/* Custom regime builder, define and run your own synthetic scenario. */}
        {!regimesError && (
          <section className="border-b border-line bg-canvas-card/40">
            <div className="container-wide py-8">
              <div className="grid gap-8 md:grid-cols-12">
                <div className="md:col-span-4">
                  <div className="flex items-center gap-2">
                    <p className="text-[10px] uppercase tracking-[0.16em] text-ink-subtle font-medium">
                      Custom regime
                    </p>
                    {isCustom && (
                      <span className="inline-block text-[9px] uppercase tracking-wider px-1.5 py-0.5 border rounded border-accent/30 bg-accent/10 text-accent-muted">
                        active
                      </span>
                    )}
                  </div>
                  <h2 className="mt-2 display text-2xl font-bold tracking-tight text-ink">
                    Define your own scenario.
                  </h2>
                  <p className="mt-2 text-sm text-ink-subtle leading-relaxed">
                    Set an annualized drift and volatility, a horizon, and any
                    single-day shocks. The same behavioral policy is replayed
                    against the path you describe, built on the fly, never stored.
                  </p>
                  {isCustom && (
                    <Link
                      href={`/t/${slug}/stress` as `/t/${string}/stress`}
                      className="mt-4 inline-block text-xs text-ink-muted hover:text-ink transition-colors"
                    >
                      ← Back to curated regimes
                    </Link>
                  )}
                </div>
                <div className="md:col-span-8">
                  <CustomRegimeBuilder slug={slug} initial={customInitial} />
                </div>
              </div>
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
                    <div className="flex items-baseline justify-between gap-3 pb-5 flex-wrap">
                      <div>
                        <h2 className="display text-2xl font-bold tracking-tight text-ink">
                          Policy under {displayName}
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
                      <div className="text-xs text-ink-subtle space-y-1 text-right">
                        <p className="flex items-center justify-end gap-2">
                          <span aria-hidden className="inline-block w-6 h-px bg-ink" />
                          <span>Simulated policy</span>
                        </p>
                        <p className="flex items-center justify-end gap-2">
                          <span
                            aria-hidden
                            className="inline-block w-6 h-px border-t border-dashed border-ink/40"
                          />
                          <span>Trader&apos;s actual record</span>
                        </p>
                        <p className="italic pt-1 opacity-70">Hover for day-by-day detail</p>
                      </div>
                    </div>
                    <div className="text-ink rounded-xl border border-line bg-canvas-card p-3 md:p-4">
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
                    <div className="mt-4 text-xs text-ink-subtle flex items-center gap-x-4 gap-y-2 flex-wrap">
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
                  <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line shadow-soft content-start">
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
                    <h2 className="display text-2xl font-bold tracking-tight text-ink">
                      What happened
                    </h2>
                    <p className="mt-2 text-sm text-ink-subtle leading-relaxed">
                      Composed deterministically from the policy decisions. The
                      same input always yields the same paragraph, with no LLM,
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

                    <div className="rounded-xl border border-warn/30 bg-warn/5 p-3.5 text-xs text-warn/90 leading-relaxed">
                      <strong className="text-warn">Important:</strong> Single
                      deterministic path. The policy is rules-derived from
                      observed behavior, not the trader&apos;s actual algorithm.
                      Past performance does not guarantee future results.
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Adversarial resilience, opt-in (?resilience=1), curated regimes only. */}
            {!isCustom && activeRegime && (
              <section className="border-b border-line">
                <div className="container-wide py-12">
                  <div className="grid gap-12 md:grid-cols-12">
                    <div className="md:col-span-4">
                      <h2 className="display text-2xl font-bold tracking-tight text-ink">
                        Adversarial resilience
                      </h2>
                      <p className="mt-2 text-sm text-ink-subtle leading-relaxed">
                        How much of the edge survives a competitor who knows the
                        playbook and fades the policy&apos;s fills, hardest on
                        forced stop exits. A resilience disclosure, not a verdict
                        on the trader.
                      </p>
                    </div>
                    <div className="md:col-span-8">
                      {trader.adversarialOptOut ? (
                        <p className="text-sm text-ink-subtle italic">
                          {trader.displayName} has opted out of adversarial resilience
                          testing.
                        </p>
                      ) : resilienceError ? (
                        <div className="rounded-xl border border-danger/30 bg-danger/5 p-4 text-sm">
                          <p className="font-semibold text-danger">Resilience test failed</p>
                          <p className="mt-1 text-ink-muted">{resilienceError}</p>
                        </div>
                      ) : resilience ? (
                        <ResiliencePanel data={resilience} />
                      ) : (
                        <div className="flex items-center gap-4 flex-wrap">
                          <Button asChild variant="secondary" size="sm">
                            <Link
                              href={
                                `/t/${slug}/stress?regime=${activeRegime.id}&resilience=1` as `/t/${string}/stress`
                              }
                              prefetch={false}
                            >
                              Run resilience test
                            </Link>
                          </Button>
                          <span className="text-xs text-ink-subtle">
                            Re-runs the policy against a playbook-aware competitor.
                            Deterministic; nothing stored.
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* Investor-allocation overlay, the simulated path scaled to the
                viewer's own dollars. Pure linear scaling of the policy curve. */}
            <section className="border-b border-line">
              <div className="container-wide py-12">
                <div className="grid gap-12 md:grid-cols-12">
                  <div className="md:col-span-4">
                    <h2 className="display text-2xl font-bold tracking-tight text-ink">
                      Your mirrored account
                    </h2>
                    <p className="mt-2 text-sm text-ink-subtle leading-relaxed">
                      What this regime would have done to your allocation if you had
                      mirrored {trader.displayName}. Pick an amount; the dollar
                      figures scale, the percentage path doesn&apos;t.
                    </p>
                  </div>
                  <div className="md:col-span-8">
                    <InvestorOverlay
                      equityCurve={runResult.results.equity_curve}
                      startingEquity={100_000}
                      feeShare={Number(trader.performanceFeeShare)}
                      regimeName={displayName}
                    />
                  </div>
                </div>
              </div>
            </section>

            {/* Investor Persona Lens, multi-archetype reading of the result */}
            {runResult.personas && runResult.personas.verdicts.length > 0 && (
              <section className="border-b border-line">
                <div className="container-wide py-12">
                  <div className="grid gap-12 md:grid-cols-12">
                    <div className="md:col-span-4">
                      <h2 className="display text-2xl font-bold tracking-tight text-ink">
                        Investor lens
                      </h2>
                      <p className="mt-2 text-sm text-ink-subtle leading-relaxed">
                        The same result, read through four investor archetypes.
                        Each weights drawdown, return, recovery, and survival
                        differently. The spread itself is the signal. When the
                        panel disagrees, your own tolerance is the tiebreaker.
                      </p>
                      <p className="mt-3 text-xs text-ink-subtle italic leading-relaxed">
                        Deterministic verdicts. Not allocation advice, just a
                        disclosure of how different profiles would read these
                        numbers.
                      </p>
                    </div>
                    <div className="md:col-span-8">
                      <p className="text-ink leading-relaxed text-[15px]">
                        {runResult.personas.consensus}
                      </p>
                      <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line shadow-soft">
                        {runResult.personas.verdicts.map((v) => (
                          <PersonaCard key={v.persona_id} verdict={v} />
                        ))}
                      </div>
                      <div className="mt-4 flex items-center gap-3 text-xs text-ink-subtle">
                        <span>Spread:</span>
                        <div className="flex-1 h-1 bg-line rounded-full overflow-hidden">
                          <div
                            className="h-full bg-ink"
                            style={{ width: `${runResult.personas.diversity}%` }}
                          />
                        </div>
                        <span className="nums">{runResult.personas.diversity}/100</span>
                      </div>
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* Policy thresholds, for the curious */}
            <section className="border-b border-line">
              <div className="container-wide py-12">
                <div className="grid gap-12 md:grid-cols-12">
                  <div className="md:col-span-4">
                    <h2 className="display text-2xl font-bold tracking-tight text-ink">
                      Policy thresholds
                    </h2>
                    <p className="mt-2 text-sm text-ink-subtle leading-relaxed">
                      The rules-of-thumb derived from this trader&apos;s
                      chain. The simulator runs these decisions day-by-day.
                    </p>
                  </div>
                  <div className="md:col-span-8 grid grid-cols-2 sm:grid-cols-3 gap-px overflow-hidden rounded-xl border border-line bg-line shadow-soft">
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

/** Parse the custom-regime URL params into an engine-ready spec, or null when
 *  the required drift/vol are missing or unparseable. The engine clamps every
 *  field, so this only needs to be lenient and safe, not authoritative. */
function parseCustomSpec(sp: {
  mu?: string;
  sigma?: string;
  days?: string;
  shocks?: string;
  cname?: string;
}): {
  mu: number;
  sigma: number;
  days: number;
  shocks: { day: number; magnitude: number }[];
  name?: string;
} | null {
  const mu = Number(sp.mu);
  const sigma = Number(sp.sigma);
  if (!Number.isFinite(mu) || !Number.isFinite(sigma)) return null;
  const days = Number(sp.days);
  const shocks = (sp.shocks ?? '')
    .split(',')
    .map((pair) => {
      const [d, m] = pair.split(':');
      return { day: Number(d), magnitude: Number(m) };
    })
    .filter((s) => Number.isFinite(s.day) && Number.isFinite(s.magnitude))
    .slice(0, 12);
  return {
    mu,
    sigma,
    days: Number.isFinite(days) ? days : 252,
    shocks,
    name: sp.cname,
  };
}

function scoreTone(score: number): string {
  if (score >= 70) return 'text-success';
  if (score >= 40) return 'text-ink';
  return 'text-warn';
}

function ResilienceSparkline({
  baseline,
  adversarial,
}: {
  baseline: number[];
  adversarial: number[];
}) {
  const all = [...baseline, ...adversarial];
  if (all.length === 0) return null;
  const min = Math.min(...all);
  const max = Math.max(...all);
  const range = max - min || 1;
  const W = 320;
  const H = 80;
  const toPoints = (arr: number[]) =>
    arr
      .map((v, i) => {
        const x = (i / (arr.length - 1 || 1)) * W;
        const y = H - ((v - min) / range) * H;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="w-full h-20"
      preserveAspectRatio="none"
      role="img"
      aria-label="Baseline versus adversarial equity curve"
    >
      <polyline
        points={toPoints(baseline)}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        className="text-ink"
      />
      <polyline
        points={toPoints(adversarial)}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeDasharray="3 2"
        className="text-danger/90"
      />
    </svg>
  );
}

function ResiliencePanel({ data }: { data: StressResilienceResponse }) {
  const score = data.resilience_score;
  return (
    <div className="space-y-6">
      <div className="grid sm:grid-cols-[auto_1fr] gap-6 items-center">
        <div className="text-center sm:text-left shrink-0">
          {score === null ? (
            <>
              <p className="text-3xl font-medium nums text-ink-muted leading-none">N/A</p>
              <p className="mt-2 text-xs text-ink-subtle max-w-[11rem]">
                No meaningful edge to tax in this regime.
              </p>
            </>
          ) : (
            <>
              <p className={`text-5xl font-medium nums leading-none ${scoreTone(score)}`}>
                {score}
                <span className="text-2xl text-ink-subtle">/100</span>
              </p>
              <p className="mt-2 text-xs text-ink-subtle">edge retained under attack</p>
            </>
          )}
        </div>
        <div>
          <ResilienceSparkline
            baseline={data.baseline_curve}
            adversarial={data.adversarial_curve}
          />
          <div className="mt-2 flex items-center gap-4 text-xs text-ink-subtle">
            <span className="flex items-center gap-1.5">
              <span aria-hidden className="inline-block w-5 h-px bg-ink" /> Baseline
            </span>
            <span className="flex items-center gap-1.5">
              <span
                aria-hidden
                className="inline-block w-5 h-px border-t border-dashed border-danger/70"
              />{' '}
              Under attack
            </span>
          </div>
        </div>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-px overflow-hidden rounded-xl border border-line bg-line shadow-soft">
        <Metric
          label="Baseline return"
          value={fmtPct(data.baseline_return)}
          tone={data.baseline_return >= 0 ? 'positive' : 'negative'}
        />
        <Metric
          label="Under attack"
          value={fmtPct(data.adversarial_return)}
          tone={data.adversarial_return >= 0 ? 'positive' : 'negative'}
        />
        <Metric
          label="Edge taxed away"
          value={fmtPctUnsigned(Math.max(0, data.cost_drag), 1)}
          tone="negative"
        />
        <Metric
          label="Fills faded"
          value={
            data.stop_exit_count > 0
              ? `${data.fill_count} · ${data.stop_exit_count} stops`
              : `${data.fill_count}`
          }
        />
      </div>
      <p className="text-ink leading-relaxed text-[15px]">{data.narrative}</p>
    </div>
  );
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
    <div className="bg-canvas-card px-4 py-4">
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
    <div className="bg-canvas-card px-4 py-4">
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
    <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded border border-line/60 bg-canvas-card">
      <span aria-hidden className={`inline-block h-1.5 w-1.5 rounded-full ${cls}`} />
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
      <div className="rounded-xl border border-danger/30 bg-danger/5 p-4 text-sm">
        <p className="font-semibold text-danger">{title}</p>
        <p className="mt-1 text-ink-muted">{detail}</p>
      </div>
    </Panel>
  );
}

const VERDICT_STYLES: Record<
  PersonaVerdict['verdict'],
  { label: string; cls: string }
> = {
  invest: { label: 'Invest', cls: 'text-success border-success/30 bg-success/5' },
  consider: { label: 'Consider', cls: 'text-success/90 border-success/20 bg-success/5' },
  hold: { label: 'Hold', cls: 'text-ink-muted border-line bg-canvas-card' },
  caution: { label: 'Caution', cls: 'text-warn border-warn/30 bg-warn/5' },
  fade: { label: 'Fade', cls: 'text-danger border-danger/30 bg-danger/5' },
};

function PersonaCard({ verdict }: { verdict: PersonaVerdict }) {
  const style = VERDICT_STYLES[verdict.verdict];
  return (
    <div className="group bg-canvas-card px-5 py-5 transition-colors duration-150 hover:bg-canvas-alt">
      <div className="flex items-baseline justify-between gap-3 mb-3">
        <div>
          <p className="text-[10px] uppercase tracking-[0.16em] text-ink-subtle font-medium">
            {verdict.short_label}
          </p>
          <h3 className="mt-1 text-base font-medium tracking-tight text-ink">
            {verdict.persona_name}
          </h3>
        </div>
        <span
          className={`shrink-0 inline-flex items-center px-2 py-0.5 text-[11px] uppercase tracking-wider border rounded transition-colors ${style.cls}`}
        >
          {style.label}
        </span>
      </div>
      <p className="text-sm text-ink-muted leading-relaxed">{verdict.reason}</p>
      <div className="mt-4 flex items-center gap-2 text-[11px] text-ink-subtle">
        <span>Conviction</span>
        <div className="flex-1 h-1 bg-line rounded-full overflow-hidden">
          <div
            className="h-full bg-ink/70 transition-all duration-300 group-hover:bg-ink"
            style={{ width: `${verdict.score}%` }}
          />
        </div>
        <span className="nums tabular-nums">{verdict.score}</span>
      </div>
    </div>
  );
}
