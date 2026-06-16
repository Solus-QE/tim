import Link from 'next/link';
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
import { Parallax, ScrollSlideX } from '@/components/landing/parallax';
import { loadChainTicker, loadPlatformStats } from '@/lib/traders';

/** Inline stagger offset for [data-rv] children inside <Reveal stagger>. */
const rv = (ms: number) => ({ '--rv-d': `${ms}ms` }) as React.CSSProperties;

export default async function LandingPage() {
  const [stats, ticker] = await Promise.all([loadPlatformStats(), loadChainTicker()]);

  return (
    <>
      {/* 1 · Hero — a full-bleed liquid mercury frame behind the transparent
            header, carrying one monumental whisper-weight statement. Pulled up
            under the sticky header so the frame bleeds to the very top. */}
      <div className="-mt-[100px]">
        <HeroPhoto />
      </div>

      {/* 2 · The idea — one calm thought, resolved word by word on scroll. The
            statement stands alone; no label competes with it. */}
      <ScrollStatement text="A track record should be something you verify, not something you are asked to trust." />

      {/* 3 · By the numbers — honest live counts and structural facts, stated
            still and large in the monochrome register. */}
      <StatsGrid
        chainTradeCount={stats.chainTradeCount}
        verifiedTraderCount={stats.verifiedTraderCount}
        anchorCount={stats.anchorCount}
      />

      {/* 4 · The pinned morphing pillars act. */}
      <PillarsSequence />

      {/* 5 · Anchored to Bitcoin — the scattered field of real anchors over the
            liquid frame. */}
      <AnchorScatter entries={ticker} />

      {/* 6 · The mechanism — the live tamper demo, the signature proof. The
            section opts into `dark` so the token-based tamper demo renders on the
            dark frame (its green/red data semantics stay). */}
      <section className="dark border-t border-white/10 bg-black">
        <Reveal stagger className="container-wide py-24 md:py-32">
          <div className="grid gap-x-12 gap-y-6 md:grid-cols-12 md:items-end">
            <div className="md:col-span-7">
              <p data-rv className="mono-eyebrow text-neutral-500">
                The mechanism
              </p>
              <Parallax distance={18} className="mt-6">
                <h2
                  data-rv
                  style={rv(90)}
                  className="mono-head text-[clamp(2.5rem,6vw,5rem)] text-white"
                >
                  Forge one digit.
                  <br />
                  Break every hash after it.
                </h2>
              </Parallax>
            </div>
            <p
              data-rv
              style={rv(180)}
              className="mono-body text-pretty text-[17px] text-neutral-400 md:col-span-5 md:max-w-sm md:justify-self-end"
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

      {/* 7 · The product — real captures of the running app. */}
      <section className="border-t border-white/10 bg-black">
        <Reveal stagger>
          <div className="container-wide pt-24 md:pt-32">
            <p data-rv className="mono-eyebrow text-neutral-500">
              The product
            </p>
            <div className="mt-6 flex flex-col gap-x-12 gap-y-4 md:flex-row md:items-end md:justify-between">
              <Parallax distance={14} className="max-w-xl">
                <h2
                  data-rv
                  style={rv(90)}
                  className="mono-head text-[clamp(2.5rem,6vw,5rem)] text-white"
                >
                  As it runs today.
                </h2>
              </Parallax>
              <p
                data-rv
                style={rv(170)}
                className="mono-body max-w-sm text-pretty text-[17px] text-neutral-400 md:pb-1"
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

      {/* 8 · Built for both sides — a calm black editorial break, two columns
            split by a single hairline. No card chrome, no numbered lists. */}
      <section className="relative bg-black text-white">
        <Reveal stagger className="container-hero py-28 md:py-44">
          <p data-rv className="mono-eyebrow text-white/50">
            Two sides, one record
          </p>
          <ScrollSlideX from="3%" to="-7%" className="mt-8">
            <h2
              data-rv
              style={rv(80)}
              className="mono-display max-w-4xl text-[clamp(2.5rem,6.5vw,5rem)] text-white"
            >
              Built for how you invest, or how you trade.
            </h2>
          </ScrollSlideX>
          <div className="mt-16 grid md:mt-20 md:grid-cols-2">
            <AudienceColumn
              delay={160}
              eyebrow="For investors"
              title="Allocate to verified strategies"
              body="Every track record is re-derived from a Bitcoin-anchored chain, so the past cannot be quietly edited. Your capital stays in your own brokerage account, and you can stress-test any strategy across market regimes before a dollar moves."
              ctaHref="/marketplace"
              ctaLabel="Browse traders"
              className="border-t border-white/15 pt-9 md:border-r md:pr-14 md:pt-10"
            />
            <AudienceColumn
              delay={240}
              eyebrow="For traders"
              title="Turn your edge into capital"
              body="Connect Alpaca and your verified history builds itself from broker fills. Performance fees accrue only on a high-watermark basis, never fixed charges, and your public profile stays pseudonymous until you choose otherwise."
              ctaHref="/dashboard/trader/onboarding"
              ctaLabel="Apply as a trader"
              className="border-t border-white/15 pt-9 md:pl-14 md:pt-10"
            />
          </div>
        </Reveal>
      </section>

      {/* 9 · Closing CTA over the mercury field, wrapping the waitlist. */}
      <CtaRidge id="waitlist">
        <WaitlistForm defaultPersona="investor" source="footer" tone="mono" />
      </CtaRidge>
    </>
  );
}

/* ── pieces ────────────────────────────────────────────────────────── */

/** One side of the marketplace as a quiet editorial column: a label, a head,
 *  flowing prose, and a single ghost link. Separated from its sibling by one
 *  hairline rather than a card border. */
function AudienceColumn({
  eyebrow,
  title,
  body,
  ctaHref,
  ctaLabel,
  className,
  delay,
}: {
  eyebrow: string;
  title: string;
  body: string;
  ctaHref: string;
  ctaLabel: string;
  className: string;
  delay: number;
}) {
  return (
    <div data-rv style={rv(delay)} className={className}>
      <p className="mono-eyebrow text-white/45">{eyebrow}</p>
      <h3 className="mono-head mt-6 text-[clamp(1.9rem,3vw,2.6rem)] text-white">{title}</h3>
      <p className="mono-body mt-6 max-w-md text-pretty text-[17px] text-white/60">{body}</p>
      <Link
        href={ctaHref}
        className="group mt-8 inline-flex items-center gap-2 text-[12px] font-medium uppercase tracking-[0.18em] text-white"
      >
        <span className="border-b border-white/40 pb-1 transition-colors group-hover:border-transparent">
          {ctaLabel}
        </span>
        <span className="inline-block transition-transform duration-300 group-hover:translate-x-1">
          {'→'}
        </span>
      </Link>
    </div>
  );
}
