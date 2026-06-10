import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Reveal } from '@/components/reveal';
import { WaitlistForm } from '@/components/waitlist-form';
import { ChainTamperDemo } from '@/components/landing/chain-tamper-demo';
import { ShotCarousel } from '@/components/landing/shot-carousel';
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
      {/* 1 · Hero: big balanced headline, left on mobile, centered on desktop. */}
      <section className="relative overflow-hidden bg-canvas">
        <div className="dot-grid pointer-events-none absolute inset-0" aria-hidden />
        <div className="container-hero relative pb-16 pt-14 md:pb-24 md:pt-24">
          <div className="mx-auto flex max-w-[1080px] flex-col items-start text-left md:items-center md:text-center">
            <p className="kicker rise" style={{ animationDelay: '40ms' }}>
              Verified algorithmic trading
            </p>
            <h1
              className="display rise mt-5 text-balance text-[clamp(2.8rem,6vw,4.6rem)] text-ink"
              style={{ animationDelay: '120ms' }}
            >
              Stop trusting screenshots. Start{' '}
              <span className="text-shine">verifying</span> performance.
            </h1>
            <p
              className="lede rise mt-6 max-w-2xl text-base text-ink-muted md:text-lg"
              style={{ animationDelay: '200ms' }}
            >
              Sisul reads a trader&apos;s full broker history, hashes every trade
              into a chain, and anchors it to Bitcoin. Verified traders,
              accredited investors, and a track record anyone can check.
            </p>
            <div
              className="rise mt-9 flex flex-wrap items-center gap-3 md:justify-center"
              style={{ animationDelay: '280ms' }}
            >
              <Button asChild size="lg" variant="primary">
                <Link href="/marketplace">Browse verified traders</Link>
              </Button>
              <Button asChild size="lg" variant="secondary">
                <Link href="/how-it-works">How verification works</Link>
              </Button>
            </div>
            <p
              className="nums rise mt-9 text-[11px] tracking-tight text-ink-subtle"
              style={{ animationDelay: '360ms' }}
            >
              sha256(trade + prev) for every fill · chain roots timestamped to
              Bitcoin · re-derivable by anyone
            </p>
          </div>

          {/* The marquee visual: a real screenshot of a live profile. */}
          <div className="float-slow">
            <BrowserShot
              src="/shots/profile.png"
              alt="A verified trader profile on Sisul, showing re-derived metrics and an intact hash chain"
              url="sisul.app/t/vega-edge"
              className="rise mx-auto mt-14 max-w-5xl md:mt-20"
              style={{ animationDelay: '440ms' }}
            />
          </div>
        </div>
      </section>

      {/* 2 · The mechanism: a dark inset panel holding the live tamper demo. */}
      <section className="bg-canvas pb-2 md:pb-3">
        <Reveal>
        <div className="panel-inset dark bg-canvas">
          <div className="container-wide py-20 md:py-28">
            <div className="grid gap-x-12 gap-y-6 md:grid-cols-12 md:items-end">
              <div className="md:col-span-7">
                <p className="kicker">The mechanism</p>
                <h2 className="display mt-4 text-[clamp(1.9rem,3.6vw,2.9rem)] text-cream">
                  Forge one digit.
                  <br />
                  Break every hash after it.
                </h2>
              </div>
              <p className="text-sm leading-relaxed text-ink-muted md:col-span-5 md:max-w-sm md:justify-self-end">
                Every fill is hashed together with the hash of the fill before
                it. The verifier re-derives the whole chain from broker history
                and compares the root to a Bitcoin timestamp. An edited past has
                nowhere to hide. Try it:
              </p>
            </div>
            <div className="mt-10 md:mt-12">
              <ChainTamperDemo />
            </div>
          </div>
        </div>
        </Reveal>
      </section>

      {/* 3 · The product: a carousel of real captures (the honest stand-in
            for a customer-stories slider). */}
      <section className="bg-canvas">
        <Reveal>
          <div className="container-wide pt-20 md:pt-28">
            <div className="grid gap-x-12 gap-y-4 md:grid-cols-12 md:items-end">
              <div className="md:col-span-7">
                <p className="kicker">The product</p>
                <h2 className="display mt-4 text-[clamp(1.9rem,3.6vw,2.9rem)] text-ink">
                  As it runs today.
                </h2>
              </div>
              <p className="text-sm leading-relaxed text-ink-muted md:col-span-5 md:max-w-sm md:justify-self-end">
                No mock graphics. These are captures of the running app, seeded
                with labeled demo data while real applicants onboard.
              </p>
            </div>
          </div>
          <div className="mt-12">
            <ShotCarousel />
          </div>
        </Reveal>
      </section>

      {/* 4 · Why verification: split title, the honest ledger, the workflow. */}
      <section className="bg-canvas">
        <Reveal className="container-wide py-20 md:py-28">
          <div className="grid gap-x-12 gap-y-6 md:grid-cols-12 md:items-end">
            <div className="md:col-span-7">
              <p className="kicker">Why verification</p>
              <h2 className="display mt-4 text-[clamp(1.9rem,3.6vw,2.9rem)] text-ink">
                The only numbers here are real ones.
              </h2>
            </div>
            <p className="text-sm leading-relaxed text-ink-muted md:col-span-5 md:max-w-sm md:justify-self-end">
              Pre-launch and pre-license, so there are no customers to quote and
              no AUM to brag about. What exists today is counted below, live
              from the database.
            </p>
          </div>

          {/* Ledger strip: real platform counts, nothing invented. */}
          <div className="mt-14 grid gap-x-8 gap-y-10 border-t border-line pt-10 sm:grid-cols-2 lg:grid-cols-4">
            <StatCell value={stats.chainTradeCount.toLocaleString()} label="trades in chains" />
            <StatCell value={stats.verifiedTraderCount.toLocaleString()} label="verified traders" />
            <StatCell value={stats.anchorCount.toLocaleString()} label="Bitcoin anchors" />
            <StatCell value="$0" label="held in custody, ever" />
          </div>
          <p className="nums mt-10 text-[11px] tracking-tight text-ink-subtle">
            rails: Alpaca brokerage accounts · OpenTimestamps anchoring · built
            for SEC Rule 506(c) · pre-license, no capital deployed
          </p>

          {/* The workflow rows. */}
          <div className="mt-20 space-y-14 border-t border-line md:space-y-0 md:divide-y md:divide-line">
            {WORKFLOWS.map((w, i) => (
              <WorkflowRow key={w.title} index={i} {...w} />
            ))}
          </div>
        </Reveal>
      </section>

      {/* 5 · Pricing promo: the real fee model on the warm tint band. */}
      <section className="border-t border-line bg-canvas-alt">
        <Reveal className="container-wide grid items-center gap-x-16 gap-y-10 py-20 md:grid-cols-12 md:py-28">
          <div className="md:col-span-6">
            <p className="kicker">Pricing</p>
            <h2 className="display mt-4 text-[clamp(1.9rem,3.6vw,2.9rem)] text-ink">
              Performance fees only.
            </h2>
            <p className="lede mt-5 max-w-md text-ink-muted">
              Fees accrue on profits above a high-watermark, never on deposits
              and never on losses. Lose money, pay nothing. You never pay twice
              for the same gain.
            </p>
            <Button asChild variant="primary" className="mt-7">
              <Link href="/how-it-works">See how fees work</Link>
            </Button>
          </div>
          <div className="md:col-span-6">
            <ProductWindow label="fees · profit-share">
              <div className="flex min-h-[140px] items-center">
                <MiniFeeBar />
              </div>
            </ProductWindow>
          </div>
        </Reveal>
      </section>

      {/* 6 · Tailored: the two sides of the marketplace. */}
      <section className="border-t border-line bg-canvas">
        <Reveal className="container-wide py-20 md:py-28">
          <p className="kicker">Built for both sides</p>
          <h2 className="display mt-4 max-w-2xl text-[clamp(1.9rem,3.6vw,2.9rem)] text-ink">
            Tailored to how you invest, or trade.
          </h2>
          <div className="mt-12 grid gap-6 md:grid-cols-2">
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
        </Reveal>
      </section>

      {/* 7 · Final CTA: dark inset panel + waitlist. */}
      <section className="bg-canvas py-2 md:py-3">
        <Reveal>
        <div className="panel-inset dark relative bg-canvas">
          <div className="dot-grid pointer-events-none absolute inset-0" aria-hidden />
          <div className="container-wide relative grid items-end gap-12 py-24 md:grid-cols-12 md:py-32">
            <div className="md:col-span-7">
              <p className="kicker">Next</p>
              <h2 className="display mt-4 text-[clamp(2rem,4.2vw,3.5rem)] text-cream">
                Verify once.
                <br />
                <span className="headline-outline">Mirror everywhere.</span>
                <br />
                <span className="text-ink-muted">Pay on profits.</span>
              </h2>
              <p className="lede mt-6 max-w-lg text-base text-ink-muted">
                Pre-revenue, pre-license. The verification engine and the first
                verified profiles work today. Real traders, an RIA partnership,
                and live trading are next.
              </p>
            </div>
            <div className="md:col-span-5">
              <WaitlistForm defaultPersona="investor" source="footer" />
            </div>
          </div>
        </div>
        </Reveal>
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
  style,
}: {
  src: string;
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
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} className="block w-full" loading="lazy" />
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
    <div className="flex flex-col rounded-2xl border border-line bg-canvas-card p-8 shadow-soft md:p-10">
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
        <Button asChild variant={tone === 'invest' ? 'primary' : 'secondary'}>
          <Link href={ctaHref}>{ctaLabel}</Link>
        </Button>
      </div>
    </div>
  );
}
