import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { prisma } from '@/lib/db';
import { listStressRegimes, runStress, type StressRegime } from '@/lib/engine';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { StressFanChart } from '@/components/stress-fan-chart';
import { Button } from '@/components/ui/button';
import { fmtPct, fmtPctUnsigned, fmtUsd } from '@/lib/utils';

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
      'Behavioral stress simulation of a verified trader\'s strategy across market regimes.',
    robots: { index: false },
  };
}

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

  // Pull the regime library + (optionally) run a simulation in parallel.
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
              answers <em>what would happen</em> under regimes the trader hasn&apos;t
              traded through. Behavioral simulation only — projections, not
              predictions.
            </p>
            <p className="mt-3 text-xs text-ink-subtle italic max-w-2xl leading-relaxed">
              The simulator extracts a behavior fingerprint from this trader&apos;s
              verified chain (sizing, hold periods, win/loss skew) and projects how
              that behavior would play out under synthetic market paths.
            </p>
          </div>
        </header>

        {/* Regime selector */}
        {regimesError ? (
          <section className="border-b border-line">
            <div className="container-wide py-8">
              <div className="rounded-md border border-danger/30 bg-danger/5 p-4 text-sm">
                <p className="font-semibold text-danger">Stress engine unavailable</p>
                <p className="mt-1 text-ink-muted">{regimesError}</p>
              </div>
            </div>
          </section>
        ) : regimes.length === 0 ? (
          <section className="border-b border-line">
            <div className="container-wide py-8">
              <p className="text-ink-muted text-sm">No regimes available.</p>
            </div>
          </section>
        ) : (
          <section className="border-b border-line">
            <div className="container-wide py-6">
              <div className="flex items-center gap-1 flex-wrap text-sm">
                <span className="text-ink-subtle italic mr-3">Regime</span>
                {regimes.map((r) => (
                  <Link
                    key={r.id}
                    href={`/t/${slug}/stress?regime=${r.id}` as `/t/${string}/stress`}
                    prefetch={false}
                    className={
                      'px-3 py-1.5 transition-colors border-b ' +
                      (activeRegime?.id === r.id
                        ? 'border-ink text-ink font-medium'
                        : 'border-transparent text-ink-muted hover:text-ink')
                    }
                  >
                    {r.name}
                  </Link>
                ))}
              </div>
              {activeRegime && (
                <p className="mt-3 text-sm text-ink-muted max-w-3xl leading-relaxed">
                  {activeRegime.description}
                </p>
              )}
            </div>
          </section>
        )}

        {/* Run results */}
        {runError && (
          <section className="border-b border-line">
            <div className="container-wide py-8">
              <div className="rounded-md border border-danger/30 bg-danger/5 p-4 text-sm">
                <p className="font-semibold text-danger">Simulation failed</p>
                <p className="mt-1 text-ink-muted">{runError}</p>
              </div>
            </div>
          </section>
        )}

        {runResult && (
          <>
            <section className="border-b border-line">
              <div className="container-wide py-10">
                <div className="grid gap-10 lg:grid-cols-[1.6fr_1fr]">
                  <div>
                    <div className="flex items-baseline justify-between gap-3 pb-4">
                      <div>
                        <h2 className="text-lg font-medium tracking-tight text-ink">
                          Simulated outcomes
                        </h2>
                        <p className="text-sm text-ink-subtle mt-1">
                          <span className="nums text-ink-muted">
                            {runResult.path_count.toLocaleString()}
                          </span>{' '}
                          paths ×{' '}
                          <span className="nums text-ink-muted">
                            {runResult.days}
                          </span>{' '}
                          days · starting equity{' '}
                          <span className="nums text-ink-muted">$100,000</span>
                          {runResult.cached && (
                            <>
                              {' '}·{' '}
                              <span className="text-ink-subtle italic">
                                cached from a previous run
                              </span>
                            </>
                          )}
                        </p>
                      </div>
                    </div>
                    <div className="text-ink">
                      <StressFanChart
                        median={runResult.results.median_equity}
                        p10={runResult.results.p10_equity}
                        p90={runResult.results.p90_equity}
                        samples={runResult.results.sample_paths}
                        startingEquity={100_000}
                      />
                    </div>
                    <div className="mt-3 text-xs text-ink-subtle flex items-center gap-5 flex-wrap">
                      <LegendSwatch tone="band">P10–P90 band</LegendSwatch>
                      <LegendSwatch tone="line">Median path</LegendSwatch>
                      <LegendSwatch tone="dotted">Starting equity</LegendSwatch>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-px bg-line border border-line content-start">
                    <FanMetric
                      label="Median return"
                      value={fmtPct(runResult.results.median_total_return)}
                      tone={runResult.results.median_total_return >= 0 ? 'positive' : 'negative'}
                    />
                    <FanMetric
                      label="Median max DD"
                      value={fmtPctUnsigned(runResult.results.median_max_drawdown, 1)}
                      tone="negative"
                    />
                    <FanMetric
                      label="P10 return"
                      value={fmtPct(runResult.results.p10_total_return)}
                      tone={runResult.results.p10_total_return >= 0 ? 'positive' : 'negative'}
                    />
                    <FanMetric
                      label="P90 return"
                      value={fmtPct(runResult.results.p90_total_return)}
                      tone={runResult.results.p90_total_return >= 0 ? 'positive' : 'negative'}
                    />
                    <FanMetric
                      label="Worst path DD"
                      value={fmtPctUnsigned(runResult.results.worst_max_drawdown, 1)}
                      tone="negative"
                    />
                    <FanMetric
                      label="Median recovery"
                      value={
                        runResult.results.median_recovery_days === null
                          ? 'No recovery'
                          : `${runResult.results.median_recovery_days}d`
                      }
                    />
                    <FanMetric
                      label="Profitable paths"
                      value={`${(runResult.results.win_path_fraction * 100).toFixed(0)}%`}
                      tone={
                        runResult.results.win_path_fraction >= 0.5
                          ? 'positive'
                          : 'negative'
                      }
                    />
                    <FanMetric
                      label="Median end equity"
                      value={fmtUsd(
                        100_000 * (1 + runResult.results.median_total_return),
                        0,
                      )}
                    />
                  </div>
                </div>
              </div>
            </section>

            {/* Plain-English summary + disclaimer */}
            <section className="border-b border-line">
              <div className="container-wide py-10">
                <div className="grid gap-10 md:grid-cols-12">
                  <div className="md:col-span-4">
                    <h2 className="text-lg font-medium tracking-tight text-ink">
                      What it means
                    </h2>
                    <p className="mt-2 text-sm text-ink-subtle leading-relaxed">
                      Distilled to one paragraph from the distributional outputs.
                      Generated deterministically, no LLM call per view — the same
                      input always produces the same summary.
                    </p>
                  </div>
                  <div className="md:col-span-8 space-y-4">
                    <p className="text-ink leading-relaxed text-[15px]">
                      {runResult.summary}
                    </p>
                    <div className="rounded-md border border-warn/30 bg-warn/5 p-3.5 text-xs text-warn/90 leading-relaxed">
                      <strong className="text-warn">Important:</strong> This is a
                      behavioral simulation, not investment advice. It models how the
                      trader&apos;s observed behavior pattern would play out under a
                      synthetic market regime — it does not predict actual future
                      returns. Past performance, even fully verified past performance,
                      does not guarantee future results.
                    </div>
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

function FanMetric({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: 'positive' | 'negative';
}) {
  const cls =
    tone === 'positive' ? 'text-success' : tone === 'negative' ? 'text-danger' : 'text-ink';
  return (
    <div className="bg-canvas px-4 py-4">
      <p className="text-[10px] uppercase tracking-[0.16em] text-ink-subtle font-medium">
        {label}
      </p>
      <p className={`mt-2 text-lg nums tracking-tight font-medium leading-none ${cls}`}>
        {value}
      </p>
    </div>
  );
}

function LegendSwatch({
  tone,
  children,
}: {
  tone: 'band' | 'line' | 'dotted';
  children: React.ReactNode;
}) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        aria-hidden
        className={
          'inline-block ' +
          (tone === 'band'
            ? 'h-2 w-3 bg-ink/15'
            : tone === 'line'
              ? 'h-px w-3 bg-ink/80'
              : 'h-px w-3 border-t border-dashed border-ink/40')
        }
      />
      {children}
    </span>
  );
}
