import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { WaitlistForm } from '@/components/waitlist-form';
import { ChainTamperDemo } from '@/components/landing/chain-tamper-demo';
import {
  ProductWindow,
  MiniChain,
  MiniMirror,
  MiniFeeBar,
  MiniEquityChart,
} from '@/components/landing/mockups';
import { loadPlatformStats } from '@/lib/traders';

export default async function LandingPage() {
  const stats = await loadPlatformStats();

  return (
    <>
      {/* ════════════════ DARK TOP ════════════════ */}

      {/* Hero. Left-aligned, editorial; one orchestrated rise on load. */}
      <section className="hero-aura relative overflow-hidden bg-canvas">
        <div className="dot-grid">
          <div className="container-wide relative pb-16 pt-20 md:pb-24 md:pt-28">
            <div className="max-w-3xl">
              <h1
                className="display rise text-[clamp(2.7rem,5.4vw,4.3rem)] leading-[1.02] text-ink-muted"
                style={{ animationDelay: '40ms' }}
              >
                Stop trusting screenshots.
                <br />
                <span className="text-ink">Start verifying performance.</span>
              </h1>
              <p
                className="lede rise mt-7 max-w-xl text-base text-ink-muted md:text-lg"
                style={{ animationDelay: '140ms' }}
              >
                Sisul reads a trader&apos;s full broker history, hashes every
                trade into a chain, and anchors it to Bitcoin. Verified traders,
                accredited investors, and a track record anyone can check.
              </p>
              <div
                className="rise mt-9 flex flex-wrap items-center gap-x-6 gap-y-4"
                style={{ animationDelay: '220ms' }}
              >
                <Button asChild size="lg" variant="primary">
                  <Link href="/marketplace">Browse verified traders</Link>
                </Button>
                <Link
                  href="/how-it-works"
                  className="group inline-flex items-center gap-1.5 text-sm font-semibold text-ink-muted transition-colors hover:text-ink"
                >
                  How verification works
                  <span aria-hidden className="transition-transform group-hover:translate-x-0.5">→</span>
                </Link>
              </div>
              <p
                className="nums rise mt-10 border-t border-line pt-4 text-[11px] tracking-tight text-ink-subtle"
                style={{ animationDelay: '300ms' }}
              >
                sha256(trade + prev) for every fill · chain roots timestamped to
                Bitcoin · re-derivable by anyone
              </p>
            </div>

            {/* Marquee: a real screenshot, annotated from the margin rather
                than centered under the fold. */}
            <div
              className="rise mt-16 grid items-end gap-6 md:mt-20 md:grid-cols-12"
              style={{ animationDelay: '380ms' }}
            >
              <div className="md:col-span-3">
                <p className="label">A live profile</p>
                <p className="mt-3 text-sm leading-relaxed text-ink-muted">
                  Metrics re-derived from the chain on every view. Seeded demo
                  data while real applicants onboard, labeled as such.
                </p>
              </div>
              <BrowserShot
                src="/shots/profile.png"
                alt="A verified trader profile on Sisul, showing re-derived metrics and an intact hash chain"
                url="sisul.app/t/vega-edge"
                className="md:col-span-9"
              />
            </div>
          </div>
        </div>
      </section>

      {/* 01 · The mechanism: the live tamper demo. */}
      <section className="border-t border-line bg-canvas">
        <div className="container-wide py-20 md:py-28">
          <div className="grid gap-x-12 gap-y-6 md:grid-cols-12 md:items-end">
            <div className="md:col-span-7">
              <p className="kicker"><span className="nums">01</span> · The mechanism</p>
              <h2 className="display mt-4 text-[clamp(1.8rem,3.4vw,2.7rem)] leading-[1.06] text-ink">
                Forge one digit.
                <br />
                Break every hash after it.
              </h2>
            </div>
            <p className="text-sm leading-relaxed text-ink-muted md:col-span-5 md:max-w-sm md:justify-self-end">
              Every fill is hashed together with the hash of the fill before it.
              The verifier re-derives the whole chain from broker history and
              compares the root to a Bitcoin timestamp. An edited past has
              nowhere to hide. Try it:
            </p>
          </div>
          <div className="mt-10 md:mt-12">
            <ChainTamperDemo />
          </div>
        </div>
      </section>

      {/* Ledger strip: the only numbers we have, plainly. */}
      <section className="border-t border-line bg-canvas-alt">
        <div className="container-wide py-14 md:py-16">
          <div className="grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
            <StatCell value={stats.chainTradeCount.toLocaleString()} label="trades in chains" />
            <StatCell value={stats.verifiedTraderCount.toLocaleString()} label="verified traders" />
            <StatCell value={stats.anchorCount.toLocaleString()} label="Bitcoin anchors" />
            <StatCell value="$0" label="held in custody, ever" />
          </div>
          <p className="nums mt-12 border-t border-line pt-5 text-[11px] tracking-tight text-ink-subtle">
            rails: Alpaca brokerage accounts · OpenTimestamps anchoring · built
            for SEC Rule 506(c) · pre-license, no capital deployed
          </p>
        </div>
      </section>

      {/* 02 · The workflow: numbered, alternating, asymmetric. */}
      <section className="bg-canvas">
        <div className="container-wide py-20 md:py-28">
          <p className="kicker"><span className="nums">02</span> · The workflow</p>
          <h2 className="display mt-4 max-w-2xl text-[clamp(1.8rem,3.4vw,2.7rem)] leading-[1.06] text-ink">
            Automated end to end.
          </h2>
          <div className="mt-14 space-y-14 md:mt-16 md:space-y-0 md:divide-y md:divide-line">
            {WORKFLOWS.map((w, i) => (
              <WorkflowRow key={w.title} index={i} {...w} />
            ))}
          </div>
        </div>
      </section>

      {/* ════════════════ LIGHT MIDDLE ════════════════ */}
      <div className="light bg-canvas text-ink">
        {/* 03 · The product, real screenshots. */}
        <section className="bg-canvas">
          <div className="container-wide py-20 md:py-28">
            <p className="kicker"><span className="nums">03</span> · The product</p>
            <h2 className="display mt-4 max-w-2xl text-[clamp(1.8rem,3.4vw,2.7rem)] leading-[1.06] text-ink">
              As it runs today.
            </h2>
            <div className="mt-12 grid gap-6 md:grid-cols-2">
              <ShotCard
                src="/shots/marketplace.png"
                alt="The Sisul marketplace listing verified algorithmic traders"
                url="sisul.app/marketplace"
                title="Browse verified traders"
                body="Every track record on the marketplace is re-derived from the chain. Filter by return, Sharpe, and drawdown."
              />
              <ShotCard
                src="/shots/leaderboard.png"
                alt="The Sisul leaderboard ranking traders by risk-adjusted return"
                url="sisul.app/leaderboard"
                title="Ranked by risk-adjusted return"
                body="A public league table you can sort by return, Sharpe, or discipline. No login required to look."
              />
              <ShotCard
                src="/shots/stress.png"
                alt="The Sisul stress lab replaying a strategy through market regimes"
                url="sisul.app/t/…/stress"
                title="Stress-test across market regimes"
                body="Replay any strategy through curated historical and synthetic regimes before committing a dollar."
              />
              <ShotCard
                src="/shots/verify.png"
                alt="The Sisul chain verification page showing an intact hash chain"
                url="sisul.app/verify"
                title="Verify every chain independently"
                body="Re-run any chain and check the Bitcoin anchor yourself. Download the proof. Trust nothing, verify everything."
              />
            </div>
          </div>
        </section>

        {/* 04 · Diligence: the old way and the Sisul way. */}
        <section className="border-t border-line bg-canvas">
          <div className="container-wide py-20 md:py-28">
            <p className="kicker"><span className="nums">04</span> · Diligence</p>
            <h2 className="display mt-4 max-w-2xl text-[clamp(1.8rem,3.4vw,2.7rem)] leading-[1.06] text-ink">
              The old way, and the Sisul way.
            </h2>
            <div className="mt-10 overflow-hidden rounded-xl border border-line bg-canvas-card shadow-soft">
              <div className="hidden grid-cols-[1.6fr_1fr_1fr_1fr] gap-4 border-b border-line px-6 py-3.5 md:grid">
                <span className="label">Capability</span>
                <span className="label">Before</span>
                <span className="label">With Sisul</span>
                <span className="label text-right">Result</span>
              </div>
              <ul className="divide-y divide-line">
                {COMPARISON.map((r) => (
                  <CompareRow key={r.capability} {...r} />
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* 05 · Security: anchored by the one number that matters. */}
        <section className="border-t border-line bg-canvas-alt">
          <div className="container-wide py-20 md:py-28">
            <div className="grid gap-x-16 gap-y-12 md:grid-cols-12">
              <div className="md:col-span-5">
                <p className="kicker"><span className="nums">05</span> · Security</p>
                <p className="nums mt-6 text-[clamp(4rem,9vw,6.5rem)] font-semibold leading-none tracking-tight text-ink">
                  $0
                </p>
                <h3 className="display mt-4 text-xl leading-snug text-ink">
                  held by Sisul, ever.
                </h3>
                <p className="mt-3 max-w-sm text-sm leading-relaxed text-ink-muted">
                  Your capital stays in your own brokerage account. The chain is
                  read only, and everything we claim about a trader is
                  independently checkable.
                </p>
                <Link
                  href="/legal/security"
                  className="group mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-brand underline-offset-4 hover:underline"
                >
                  Security &amp; data policy
                  <span aria-hidden className="transition-transform group-hover:translate-x-0.5">→</span>
                </Link>
              </div>
              <ul className="md:col-span-7 md:self-end">
                {SECURITY.map((s, i) => (
                  <li
                    key={s}
                    className="flex items-baseline gap-5 border-t border-line py-4 first:border-t-0 md:first:border-t"
                  >
                    <span className="nums text-xs text-ink-subtle">
                      {String(i + 1).padStart(2, '0')}
                    </span>
                    <span className="text-sm leading-relaxed text-ink-muted">{s}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      </div>

      {/* ════════════════ DARK CTA ════════════════ */}
      <section className="hero-aura bg-canvas">
        <div className="container-wide grid items-end gap-12 py-24 md:grid-cols-12 md:py-32">
          <div className="md:col-span-7">
            <p className="kicker"><span className="nums">06</span> · Next</p>
            <h2 className="display mt-4 text-[clamp(2rem,4.2vw,3.5rem)] leading-[1.05] text-ink">
              Verify once.
              <br />
              Mirror everywhere.
              <br />
              <span className="text-ink-muted">Pay on profits.</span>
            </h2>
            <p className="lede mt-6 max-w-lg text-base text-ink-muted">
              Pre-revenue, pre-license. The verification engine and the first
              verified profiles work today. Real traders, an RIA partnership, and
              live trading are next.
            </p>
          </div>
          <div className="md:col-span-5">
            <WaitlistForm defaultPersona="investor" source="footer" />
          </div>
        </div>
      </section>
    </>
  );
}

/* ── content ───────────────────────────────────────────────────────── */

const WORKFLOWS = [
  {
    title: 'Verification, fully automated',
    body: "Pull a trader's full broker history and hash it into a chain anchored to Bitcoin. No self-reported numbers anywhere in the pipeline.",
    window: 'verify · chain',
    mockup: <MiniChain />,
  },
  {
    title: 'Mirroring as a repeatable system',
    body: 'Every investor account follows the trader, scaled to size, position for position. The math is exactly proportional, so your curve is their curve.',
    window: 'dashboard · mirror',
    mockup: <MiniMirror />,
  },
  {
    title: 'Risk your team can actually see',
    body: 'Replay any strategy through curated market regimes before a dollar moves. Four investor archetypes read the same result and disagree in the open.',
    window: 'stress · regime',
    mockup: <MiniEquityChart variant="shock" />,
  },
  {
    title: 'Fees that align incentives',
    body: 'Performance fees only, on a high-watermark basis. Lose money, pay nothing. You never pay twice for the same gain.',
    window: 'fees · profit-share',
    mockup: <MiniFeeBar />,
  },
];

const COMPARISON = [
  { capability: 'Track-record verification', before: 'Trust screenshots', after: 'Bitcoin-anchored chain', result: 'Tamper-evident' },
  { capability: 'Custody of funds', before: 'Pooled, locked up', after: 'Your own brokerage', result: 'Withdraw anytime' },
  { capability: 'Fee structure', before: '2-and-20, win or lose', after: 'Performance only', result: 'Aligned' },
  { capability: 'Minimum allocation', before: '$1M+ minimums', after: 'From $10K', result: 'Accessible' },
  { capability: 'Transparency', before: 'Quarterly letters', after: 'Live positions', result: 'Real-time' },
  { capability: 'Onboarding diligence', before: 'Weeks of review', after: 'Verify on day one', result: 'Instant' },
];

const SECURITY = [
  'Audit trail on every state change',
  'Funds never held by Sisul',
  'Hash-chained end to end',
  'Independently verifiable at /verify',
  'Signed, revocable sessions',
  'CSRF checks and API rate limits',
];

/* ── pieces ────────────────────────────────────────────────────────── */

function StatCell({ value, label }: { value: string; label: string }) {
  return (
    <div className="border-l border-line pl-6">
      <p className="nums text-[clamp(2.4rem,4.6vw,3.6rem)] font-semibold leading-none tracking-tight text-ink">
        {value}
      </p>
      <p className="mt-3 text-[13px] text-ink-muted">{label}</p>
    </div>
  );
}

function WorkflowRow({
  index,
  title,
  body,
  window: windowLabel,
  mockup,
}: {
  index: number;
  title: string;
  body: string;
  window: string;
  mockup: React.ReactNode;
}) {
  const flip = index % 2 === 1;
  return (
    <div className="grid items-center gap-x-16 gap-y-6 md:grid-cols-12 md:py-12">
      <div className={'md:col-span-5 ' + (flip ? 'md:order-2 md:col-start-8' : '')}>
        <p className="nums text-sm text-ink-subtle">
          {String(index + 1).padStart(2, '0')}
        </p>
        <h3 className="display mt-3 text-xl leading-snug text-ink md:text-2xl">{title}</h3>
        <p className="mt-3 max-w-md text-sm leading-relaxed text-ink-muted">{body}</p>
      </div>
      <div className={'md:col-span-7 ' + (flip ? 'md:order-1 md:col-start-1' : '')}>
        <ProductWindow label={windowLabel}>
          <div className="flex min-h-[110px] items-center">{mockup}</div>
        </ProductWindow>
      </div>
    </div>
  );
}

/** A real screenshot framed as a browser window. */
function BrowserShot({
  src,
  alt,
  url,
  className = '',
}: {
  src: string;
  alt: string;
  url?: string;
  className?: string;
}) {
  return (
    <div className={'overflow-hidden rounded-xl border border-line bg-canvas-card shadow-soft-lg ' + className}>
      <div className="flex items-center gap-2 border-b border-line px-4 py-2.5">
        <span className="flex gap-1.5" aria-hidden>
          <span className="h-2 w-2 rounded-full bg-ink/20" />
          <span className="h-2 w-2 rounded-full bg-ink/20" />
          <span className="h-2 w-2 rounded-full bg-ink/20" />
        </span>
        {url && <span className="ml-2 font-mono text-[11px] text-ink-subtle">{url}</span>}
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} className="block w-full" loading="lazy" />
    </div>
  );
}

/** A feature card whose visual is a real product screenshot. */
function ShotCard({
  src,
  alt,
  url,
  title,
  body,
}: {
  src: string;
  alt: string;
  url: string;
  title: string;
  body: string;
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-canvas-card shadow-soft">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} className="block w-full border-b border-line" loading="lazy" />
      <div className="p-6 md:p-7">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h3 className="display text-xl leading-snug text-ink">{title}</h3>
          <span className="nums text-[11px] text-ink-subtle">{url}</span>
        </div>
        <p className="mt-2.5 leading-relaxed text-ink-muted">{body}</p>
      </div>
    </div>
  );
}

function CompareRow({
  capability,
  before,
  after,
  result,
}: {
  capability: string;
  before: string;
  after: string;
  result: string;
}) {
  return (
    <li className="grid grid-cols-2 items-center gap-x-4 gap-y-1 px-6 py-4 md:grid-cols-[1.6fr_1fr_1fr_1fr]">
      <span className="flex items-center gap-2.5 font-medium text-ink">
        <span className="dot rounded-full bg-brand" aria-hidden />
        {capability}
      </span>
      <span className="hidden text-sm text-ink-subtle line-through decoration-ink-subtle/40 md:block">{before}</span>
      <span className="text-right text-sm text-ink-muted md:text-left">{after}</span>
      <span className="text-right text-sm font-semibold text-success">{result}</span>
    </li>
  );
}
