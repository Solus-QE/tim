import Link from 'next/link';
import Image, { type StaticImageData } from 'next/image';
import { ArrowRight } from 'lucide-react';
import profileShot from '../../../public/shots/profile.png';
import { Button } from '@/components/ui/button';
import { AnimatedNumber } from '@/components/ui/animated-number';
import { CornerTicks } from '@/components/ui/corner-ticks';
import { IndexKicker } from '@/components/ui/index-kicker';
import { Magnetic } from '@/components/motion/magnetic';
import { Parallax } from '@/components/motion/parallax';
import { SplitReveal } from '@/components/motion/split-reveal';
import { Reveal } from '@/components/reveal';
import { WaitlistForm } from '@/components/waitlist-form';
import { ChainTamperDemo } from '@/components/landing/chain-tamper-demo';
import { ChainTicker } from '@/components/landing/chain-ticker';
import { InteractiveDots } from '@/components/landing/interactive-dots';
import { ShotCarousel } from '@/components/landing/shot-carousel';
import {
  WorkflowRail,
  type WorkflowItem,
} from '@/components/landing/workflow-rail';
import {
  ProductWindow,
  MiniChain,
  MiniMirror,
  MiniFeeBar,
  MiniEquityChart,
} from '@/components/landing/mockups';
import { loadChainTicker, loadPlatformStats } from '@/lib/traders';

/** Inline stagger offset for [data-rv] children inside <Reveal stagger>. */
const rv = (ms: number) => ({ '--rv-d': `${ms}ms` }) as React.CSSProperties;

export default async function LandingPage() {
  const [stats, ticker] = await Promise.all([loadPlatformStats(), loadChainTicker()]);

  return (
    <>
      {/* 1 · Hero: big balanced headline, left on mobile, centered on desktop.
            data-scene markers drive the capital field's scroll director. */}
      <section data-scene="hero" className="relative overflow-hidden">
        <div className="container-hero relative pb-16 pt-14 md:pb-24 md:pt-20">
          {/* Asymmetric editorial composition: the headline owns the left
              measure at full display scale, the lede answers beneath on a
              narrower column, and the proof line sits flush right like a
              drafting annotation. The capital field carries the backdrop
              (the old InteractiveDots layer retired from this section). */}
          <div className="max-w-[1180px]">
            <p className="kicker rise" style={{ animationDelay: '40ms' }}>
              Verified algorithmic trading
            </p>
            <SplitReveal
              as="h1"
              delay={0.12}
              className="display mt-6 text-balance text-[clamp(2.9rem,7vw,6.1rem)] font-semibold leading-[0.99] tracking-[-0.03em] text-ink"
            >
              Stop trusting screenshots. Start{' '}
              <span className="text-shine">verifying</span> performance.
            </SplitReveal>
            <div className="mt-8 flex flex-wrap items-end justify-between gap-x-12 gap-y-8">
              <div className="max-w-xl">
                <p
                  className="lede rise text-pretty text-base text-ink-muted md:text-lg"
                  style={{ animationDelay: '420ms' }}
                >
                  Sisul reads a trader&apos;s full broker history, hashes every
                  trade into a chain, and anchors it to Bitcoin. Verified
                  traders, accredited investors, and a track record anyone can
                  check.
                </p>
                <div
                  className="rise mt-8 flex flex-wrap items-center gap-3"
                  style={{ animationDelay: '520ms' }}
                >
                  <Magnetic>
                    <Button asChild size="lg" variant="primary" className="group">
                      <Link href="/marketplace">
                        Browse verified traders
                        <ArrowRight
                          aria-hidden
                          className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5"
                        />
                      </Link>
                    </Button>
                  </Magnetic>
                  <Button asChild size="lg" variant="secondary" className="edge-glow">
                    <Link href="/how-it-works">How verification works</Link>
                  </Button>
                </div>
              </div>
              <p
                className="nums rise hidden text-right text-[11px] leading-relaxed tracking-tight text-ink-subtle md:block"
                style={{ animationDelay: '600ms' }}
              >
                sha256(trade + prev) for every fill
                <br />
                chain roots timestamped to Bitcoin
                <br />
                re-derivable by anyone
              </p>
            </div>
          </div>

          {/* The marquee visual: a real screenshot of a live profile, framed
              by registration marks like a measured artifact. Parallax sits
              outside float-slow so the two transforms compose. */}
          <Parallax shift={26}>
            <div className="float-slow">
              <div
                className="rise group relative mx-auto mt-14 max-w-5xl md:mt-20"
                style={{ animationDelay: '440ms' }}
              >
                <CornerTicks />
                <BrowserShot
                  image={profileShot}
                  alt="A verified trader profile on Sisul, showing re-derived metrics and an intact hash chain"
                  url="sisul.app/t/demo-quantflow"
                />
              </div>
            </div>
          </Parallax>
        </div>
      </section>

      {/* Between hero and mechanism: the latest real anchors, as a mono
          drafting strip. Honest data as texture; links go to the proof. */}
      <ChainTicker entries={ticker} />

      {/* 2 · The mechanism: a deep inset panel holding the live tamper demo. */}
      <section data-scene="mechanism" className="pb-2 md:pb-3">
        <Reveal stagger>
          {/* 90% deep fill: the field's chain formation reads through
              faintly while the panel keeps its contrast. */}
          <div className="panel-inset dark bg-canvas-deep/90">
            <div className="container-wide py-20 md:py-28">
              <div className="grid gap-x-12 gap-y-6 md:grid-cols-12 md:items-end">
                <div className="md:col-span-7">
                  <IndexKicker index="01">The mechanism</IndexKicker>
                  <h2
                    data-rv
                    style={rv(90)}
                    className="display mt-4 text-balance text-[clamp(2rem,3.8vw,3.1rem)] text-cream"
                  >
                    Forge one digit.
                    <br />
                    Break every hash after it.
                  </h2>
                </div>
                <p
                  data-rv
                  style={rv(180)}
                  className="text-pretty text-sm leading-relaxed text-ink-muted md:col-span-5 md:max-w-sm md:justify-self-end"
                >
                  Every fill is hashed together with the hash of the fill before
                  it. The verifier re-derives the whole chain from broker history
                  and compares the root to a Bitcoin timestamp. An edited past has
                  nowhere to hide. Try it:
                </p>
              </div>
              <div aria-hidden data-rv style={rv(260)} className="ruler mt-10 md:mt-12" />
              <div data-rv style={rv(330)} className="mt-6 md:mt-8">
                <ChainTamperDemo />
              </div>
            </div>
          </div>
        </Reveal>
      </section>

      {/* 3 · The product: a carousel of real captures (the honest stand-in
            for a customer-stories slider). Header sits left; the shots bleed
            past the right edge of the measure. */}
      <section data-scene="product">
        <Reveal stagger>
          <div className="container-wide pt-20 md:pt-28">
            <IndexKicker index="02">The product</IndexKicker>
            <div className="mt-4 flex flex-col gap-x-12 gap-y-4 md:flex-row md:items-end md:justify-between">
              <h2
                data-rv
                style={rv(90)}
                className="display max-w-xl text-balance text-[clamp(1.9rem,3.6vw,2.9rem)] text-ink"
              >
                As it runs today.
              </h2>
              <p
                data-rv
                style={rv(170)}
                className="max-w-sm text-pretty text-sm leading-relaxed text-ink-muted md:pb-1"
              >
                No mock graphics. These are captures of the running app, seeded
                with labeled demo data while real applicants onboard.
              </p>
            </div>
          </div>
          <div data-rv style={rv(240)} className="mt-12">
            <Parallax shift={34}>
              <ShotCarousel />
            </Parallax>
          </div>
        </Reveal>
      </section>

      {/* 4 · Why verification: split title, the honest ledger, the workflow
            rail. The counts draw themselves; the rail replaces zig-zag rows
            with a sticky reading index. */}
      <section data-scene="proof">
        <Reveal stagger className="container-wide py-20 md:py-28">
          <div className="grid gap-x-12 gap-y-6 md:grid-cols-12 md:items-end">
            <div className="md:col-span-7">
              <IndexKicker index="03">Why verification</IndexKicker>
              <h2
                data-rv
                style={rv(90)}
                className="display mt-4 text-balance text-[clamp(1.9rem,3.6vw,2.9rem)] text-ink"
              >
                The only numbers here are real ones.
              </h2>
            </div>
            <p
              data-rv
              style={rv(180)}
              className="text-pretty text-sm leading-relaxed text-ink-muted md:col-span-5 md:max-w-sm md:justify-self-end"
            >
              Pre-launch and pre-license, so there are no customers to quote and
              no AUM to brag about. What exists today is counted below, live
              from the database.
            </p>
          </div>

          {/* Ledger strip: real platform counts, nothing invented. The rule
              draws in, then each figure counts up from zero on first view. */}
          <div aria-hidden className="rule-draw mt-14 h-px bg-line" style={rv(220)} />
          <div className="grid gap-x-8 gap-y-10 pt-10 sm:grid-cols-2 lg:grid-cols-4">
            <StatCell value={stats.chainTradeCount} label="trades in chains" delay={260} />
            <StatCell value={stats.verifiedTraderCount} label="verified traders" delay={330} />
            <StatCell value={stats.anchorCount} label="Bitcoin anchors" delay={400} />
            <StatCell value="$0" label="held in custody, ever" delay={470} />
          </div>
          <p
            data-rv
            style={rv(540)}
            className="nums mt-10 text-[11px] tracking-tight text-ink-subtle"
          >
            rails: Alpaca brokerage accounts · OpenTimestamps anchoring · built
            for SEC Rule 506(c) · pre-license, no capital deployed
          </p>

          {/* The workflow rail. */}
          <div className="mt-20 border-t border-line pt-14 md:mt-24 md:pt-16">
            <WorkflowRail items={WORKFLOWS} />
          </div>
        </Reveal>
      </section>

      {/* 5 · Pricing promo on the warm tint band. Asymmetric split: the fee
            window leads at 7 columns, the copy answers at 5. */}
      <section className="border-t border-line bg-canvas-alt">
        <Reveal
          stagger
          className="container-wide grid items-center gap-x-16 gap-y-10 py-20 md:grid-cols-12 md:py-28"
        >
          <div className="md:order-2 md:col-span-6 lg:col-span-5 lg:col-start-8">
            <IndexKicker index="04">Pricing</IndexKicker>
            <h2
              data-rv
              style={rv(90)}
              className="display mt-4 text-balance text-[clamp(1.9rem,3.6vw,2.9rem)] text-ink"
            >
              Performance fees only.
            </h2>
            <p data-rv style={rv(170)} className="lede mt-5 max-w-md text-pretty text-ink-muted">
              Fees accrue on profits above a high-watermark, never on deposits
              and never on losses. Lose money, pay nothing. You never pay twice
              for the same gain.
            </p>
            <div data-rv style={rv(250)}>
              <Button asChild variant="primary" className="group mt-7">
                <Link href="/how-it-works">
                  See how fees work
                  <ArrowRight
                    aria-hidden
                    className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5"
                  />
                </Link>
              </Button>
            </div>
          </div>
          <div
            data-rv
            style={rv(180)}
            className="md:order-1 md:col-span-6 lg:col-span-7 lg:col-start-1 lg:pr-6"
          >
            <Parallax shift={28}>
              <div className="group relative">
                <CornerTicks />
                <ProductWindow label="fees · profit-share">
                  <div className="flex min-h-[150px] items-center">
                    <MiniFeeBar />
                  </div>
                </ProductWindow>
              </div>
            </Parallax>
          </div>
        </Reveal>
      </section>

      {/* 6 · Tailored: the two sides of the marketplace. Deliberately
            symmetric; the marketplace has exactly two parties. */}
      <section className="border-t border-line">
        <Reveal stagger className="container-wide py-20 md:py-28">
          <IndexKicker index="05">Built for both sides</IndexKicker>
          <h2
            data-rv
            style={rv(90)}
            className="display mt-4 max-w-2xl text-balance text-[clamp(1.9rem,3.6vw,2.9rem)] text-ink"
          >
            Tailored to how you invest, or trade.
          </h2>
          <div className="mt-12 grid gap-6 md:grid-cols-2">
            <div data-rv style={rv(180)}>
              <AudienceCard
                tone="invest"
                eyebrow="For investors"
                title="Allocate to verified strategies"
                points={[
                  'Every track record re-derived from a Bitcoin-anchored chain',
                  'Capital stays in your own brokerage account',
                  'Stress-test any strategy across market regimes before a dollar moves',
                ]}
                ctaHref="/marketplace"
                ctaLabel="Browse traders"
              />
            </div>
            <div data-rv style={rv(260)}>
              <AudienceCard
                tone="trade"
                eyebrow="For traders"
                title="Turn your edge into capital"
                points={[
                  'Connect Alpaca and your verified history builds itself',
                  'Performance fees on a high-watermark basis, no fixed charges',
                  'Pseudonymous public profile until you choose otherwise',
                ]}
                ctaHref="/dashboard/trader/onboarding"
                ctaLabel="Apply as a trader"
              />
            </div>
          </div>
        </Reveal>
      </section>

      {/* 7 · Final CTA: deep inset panel + waitlist. */}
      <section data-scene="cta" className="py-2 md:py-3">
        <Reveal stagger>
          {/* 90% deep fill: the confluence orbit shows through behind the
              waitlist while the panel keeps its contrast. */}
          <div className="panel-inset dark relative bg-canvas-deep/90">
            <InteractiveDots />
            <div className="container-wide relative grid items-end gap-12 py-24 md:grid-cols-12 md:py-32">
              <div className="md:col-span-7">
                <p data-rv className="kicker">
                  Next
                </p>
                <h2
                  data-rv
                  style={rv(90)}
                  className="display mt-4 text-[clamp(2rem,4.2vw,3.5rem)] text-cream"
                >
                  Verify once.
                  <br />
                  <span className="headline-outline">Mirror everywhere.</span>
                  <br />
                  <span className="text-ink-muted">Pay on profits.</span>
                </h2>
                <p
                  data-rv
                  style={rv(180)}
                  className="lede mt-6 max-w-lg text-pretty text-base text-ink-muted"
                >
                  Pre-revenue, pre-license. The verification engine and the first
                  verified profiles work today. Real traders, an RIA partnership,
                  and live trading are next.
                </p>
              </div>
              <div data-rv style={rv(260)} className="md:col-span-5">
                <div className="glass edge-glow group relative rounded-xl border p-6 md:p-7">
                  <CornerTicks />
                  <WaitlistForm defaultPersona="investor" source="footer" />
                </div>
              </div>
            </div>
          </div>
        </Reveal>
      </section>
    </>
  );
}

/* ── content ───────────────────────────────────────────────────────── */

const WORKFLOWS: WorkflowItem[] = [
  {
    id: 'wf-verification',
    title: 'Verification, fully automated',
    body: "Pull a trader's full broker history and hash it into a chain anchored to Bitcoin. No self-reported numbers anywhere in the pipeline.",
    window: 'verify · chain',
    mockup: <MiniChain />,
  },
  {
    id: 'wf-mirroring',
    title: 'Mirroring as a repeatable system',
    body: 'Every investor account follows the trader, scaled to size, position for position. The math is exactly proportional, so your curve is their curve.',
    window: 'dashboard · mirror',
    mockup: <MiniMirror />,
  },
  {
    id: 'wf-risk',
    title: 'Risk your team can actually see',
    body: 'Replay any strategy through curated market regimes before a dollar moves. Four investor archetypes read the same result and disagree in the open.',
    window: 'stress · regime',
    mockup: <MiniEquityChart variant="shock" />,
  },
  {
    id: 'wf-fees',
    title: 'Fees that align incentives',
    body: 'Performance fees only, on a high-watermark basis. Lose money, pay nothing. You never pay twice for the same gain.',
    window: 'fees · profit-share',
    mockup: <MiniFeeBar />,
  },
];

/* ── pieces ────────────────────────────────────────────────────────── */

/** One honest platform count. Numbers count up from zero on first view. */
function StatCell({
  value,
  label,
  delay = 0,
}: {
  value: number | string;
  label: string;
  delay?: number;
}) {
  return (
    <div data-rv style={rv(delay)} className="border-l border-line pl-6">
      <p className="nums text-[clamp(2.4rem,4.6vw,3.6rem)] font-semibold leading-none tracking-tight text-ink">
        {typeof value === 'number' ? <AnimatedNumber value={value} /> : value}
      </p>
      <p className="mt-3 text-[13px] text-ink-muted">{label}</p>
    </div>
  );
}

/** A real screenshot framed as a browser window. A static import renders
 *  through next/image with priority (the hero shot is the LCP element);
 *  intrinsic dimensions come from the file, so recaptures keep zero CLS. */
function BrowserShot({
  image,
  alt,
  url,
  className = '',
  style,
}: {
  image: StaticImageData;
  alt: string;
  url?: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <div
      className={'overflow-hidden rounded-xl border border-line bg-canvas-card shadow-soft-lg ' + className}
      style={style}
    >
      <div className="flex items-center gap-2 border-b border-line px-4 py-2.5">
        <span className="flex gap-1.5" aria-hidden>
          <span className="h-2 w-2 rounded-full bg-ink/20" />
          <span className="h-2 w-2 rounded-full bg-ink/20" />
          <span className="h-2 w-2 rounded-full bg-ink/20" />
        </span>
        {url && <span className="ml-2 font-mono text-[11px] text-ink-subtle">{url}</span>}
        <span className="ml-auto flex items-center gap-1.5 font-mono text-[10px] text-ink-subtle">
          <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-success" />
          chain intact
        </span>
      </div>
      <Image src={image} alt={alt} priority className="block h-auto w-full" sizes="(min-width: 1100px) 1024px, 100vw" />
    </div>
  );
}

/** One side of the marketplace, as a large bordered card. */
function AudienceCard({
  tone,
  eyebrow,
  title,
  points,
  ctaHref,
  ctaLabel,
}: {
  tone: 'invest' | 'trade';
  eyebrow: string;
  title: string;
  points: string[];
  ctaHref: string;
  ctaLabel: string;
}) {
  return (
    <div className="card-hover edge-glow group relative flex h-full flex-col rounded-2xl border border-line bg-canvas-card p-8 shadow-soft md:p-10">
      <CornerTicks className="opacity-0 transition-opacity group-hover:opacity-100" />
      <p className="flex items-center gap-2">
        <span
          className={
            'dot rounded-full ' + (tone === 'invest' ? 'bg-cat-blue' : 'bg-accent')
          }
          aria-hidden
        />
        <span className="kicker">{eyebrow}</span>
      </p>
      <h3 className="display mt-4 text-2xl text-ink">{title}</h3>
      <ul className="mt-6 flex-1 space-y-3.5">
        {points.map((p, i) => (
          <li key={p} className="flex items-baseline gap-4 text-sm leading-relaxed text-ink-muted">
            <span className="nums text-xs text-ink-subtle">{String(i + 1).padStart(2, '0')}</span>
            {p}
          </li>
        ))}
      </ul>
      <div className="mt-8">
        <Button asChild variant={tone === 'invest' ? 'primary' : 'secondary'} className="group/cta">
          <Link href={ctaHref}>
            {ctaLabel}
            <ArrowRight
              aria-hidden
              className="h-4 w-4 transition-transform duration-300 group-hover/cta:translate-x-0.5"
            />
          </Link>
        </Button>
      </div>
    </div>
  );
}
