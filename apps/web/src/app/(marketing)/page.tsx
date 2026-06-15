import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CornerTicks } from '@/components/ui/corner-ticks';
import { Reveal } from '@/components/reveal';
import { WaitlistForm } from '@/components/waitlist-form';
import { ChainTamperDemo } from '@/components/landing/chain-tamper-demo';
import { AnchorScatter } from '@/components/landing/anchor-scatter';
import { ShotCarousel } from '@/components/landing/shot-carousel';
import { HeroPhoto } from '@/components/landing/hero-photo';
import { ScrollStatement } from '@/components/landing/scroll-statement';
import { StatsGrid } from '@/components/landing/stats-grid';
import { PillarsSequence } from '@/components/landing/pillars-sequence';
import { CtaRidge } from '@/components/landing/cta-ridge';
import { loadChainTicker, loadPlatformStats } from '@/lib/traders';

/** Inline stagger offset for [data-rv] children inside <Reveal stagger>. */
const rv = (ms: number) => ({ '--rv-d': `${ms}ms` }) as React.CSSProperties;

export default async function LandingPage() {
  const [stats, ticker] = await Promise.all([loadPlatformStats(), loadChainTicker()]);

  return (
    <>
      {/* 1 · Hero — full-bleed grayscale summit behind the transparent header,
            with the huge word-stack headline. Pulled up under the sticky header
            so the photo bleeds to the very top. */}
      <div className="-mt-[100px]">
        <HeroPhoto />
      </div>

      {/* 2 · The idea — one calm thought, resolved word by word on scroll. */}
      <ScrollStatement
        eyebrow="The idea"
        text="A track record should be something you verify, not something you are asked to trust."
      />

      {/* 3 · By the numbers — honest, live counts set as red serif numerals. */}
      <StatsGrid
        chainTradeCount={stats.chainTradeCount}
        verifiedTraderCount={stats.verifiedTraderCount}
        anchorCount={stats.anchorCount}
      />

      {/* 4 · What it does — a calm intro statement, then the pinned act. */}
      <ScrollStatement
        eyebrow="The platform"
        text="Four guarantees, written into the platform itself, not promised in a pitch."
      />

      {/* 5 · The pinned morphing pillars act. */}
      <PillarsSequence />

      {/* 6 · Anchored to Bitcoin — the scattered field of real anchors. */}
      <AnchorScatter entries={ticker} />

      {/* 7 · The mechanism — the live tamper demo, the signature proof. */}
      <section className="border-t border-line">
        <Reveal stagger className="container-wide py-24 md:py-32">
          <div className="grid gap-x-12 gap-y-6 md:grid-cols-12 md:items-end">
            <div className="md:col-span-7">
              <p data-rv className="kicker text-accent-muted">
                The mechanism
              </p>
              <h2
                data-rv
                style={rv(90)}
                className="display mt-5 text-[clamp(2.1rem,5vw,3.8rem)] tracking-[-0.03em] text-ink"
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
              Every fill is hashed together with the hash of the fill before it.
              The verifier re-derives the whole chain from broker history and
              compares the root to a Bitcoin timestamp. An edited past has nowhere
              to hide. Try it:
            </p>
          </div>
          <div aria-hidden data-rv style={rv(260)} className="ruler mt-12" />
          <div data-rv style={rv(330)} className="mt-8">
            <ChainTamperDemo />
          </div>
        </Reveal>
      </section>

      {/* 8 · The product — real captures of the running app. */}
      <section className="border-t border-line">
        <Reveal stagger>
          <div className="container-wide pt-24 md:pt-32">
            <p data-rv className="kicker text-accent-muted">
              The product
            </p>
            <div className="mt-5 flex flex-col gap-x-12 gap-y-4 md:flex-row md:items-end md:justify-between">
              <h2
                data-rv
                style={rv(90)}
                className="display max-w-xl text-[clamp(2.1rem,5vw,3.8rem)] tracking-[-0.03em] text-ink"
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
          <div data-rv style={rv(240)} className="mt-14">
            <ShotCarousel />
          </div>
        </Reveal>
      </section>

      {/* 9 · Built for both sides. */}
      <section className="border-t border-line bg-canvas-alt">
        <Reveal stagger className="container-wide py-24 md:py-32">
          <p data-rv className="kicker text-accent-muted">
            Built for both sides
          </p>
          <h2
            data-rv
            style={rv(90)}
            className="display mt-5 max-w-2xl text-[clamp(2.1rem,5vw,3.8rem)] tracking-[-0.03em] text-ink"
          >
            Tailored to how you invest, or trade.
          </h2>
          <div className="mt-14 grid gap-6 md:grid-cols-2">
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

      {/* 10 · Closing CTA over the ridge, wrapping the waitlist. */}
      <CtaRidge>
        <WaitlistForm defaultPersona="investor" source="footer" />
      </CtaRidge>
    </>
  );
}

/* ── pieces ────────────────────────────────────────────────────────── */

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
    <div className="card-hover group relative flex h-full flex-col rounded-md border border-line bg-canvas-card p-8 md:p-10">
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
