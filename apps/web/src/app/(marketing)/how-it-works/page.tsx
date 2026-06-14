import Link from 'next/link';
import type { Metadata } from 'next';
import { Button } from '@/components/ui/button';
import { CornerTicks } from '@/components/ui/corner-ticks';
import { IndexKicker } from '@/components/ui/index-kicker';
import { SplitReveal } from '@/components/motion/split-reveal';
import { Reveal } from '@/components/reveal';
import { ProductWindow, MiniChain, MiniFeeBar } from '@/components/landing/mockups';

export const metadata: Metadata = {
  title: 'How it works',
  description:
    'How Sisul verifies a trader’s track record, keeps investor money in the investor’s own account, and charges performance fees only, under an RIA umbrella.',
};

/** Inline stagger offset for [data-rv] children inside <Reveal stagger>. */
const rv = (ms: number) => ({ '--rv-d': `${ms}ms` }) as React.CSSProperties;

export default function HowItWorksPage() {
  return (
    <article className="relative">
      {/* Header: no background, so the field's ambient hero formation reads
          through. Above the fold, so it uses the .rise entrance rather than
          scroll-triggered Reveal. */}
      <header data-scene="hero" className="container-wide pb-10 pt-16 md:pb-14 md:pt-24">
        <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-8">
          <div className="max-w-3xl">
            <p className="kicker rise" style={{ animationDelay: '40ms' }}>
              How it works
            </p>
            <SplitReveal
              as="h1"
              delay={0.1}
              className="display mt-5 text-balance text-[clamp(2.6rem,5.5vw,4.4rem)] leading-[1.02] tracking-[-0.025em] text-ink"
            >
              Five conditions, all true at once.
            </SplitReveal>
            <p
              className="lede rise mt-6 max-w-2xl text-pretty text-lg text-ink-muted"
              style={{ animationDelay: '380ms' }}
            >
              For an individual algorithmic trader to manage other people&apos;s
              money in the US, legally, with a track record anyone can check, a
              few things all have to be true at once. Here is each one, and how
              we handle it.
            </p>
          </div>
          <p
            className="nums rise hidden text-right text-[11px] leading-relaxed tracking-tight text-ink-subtle md:block"
            style={{ animationDelay: '480ms' }}
          >
            five conditions, one platform
            <br />
            zero self-reported numbers
            <br />
            re-derivable by anyone
          </p>
        </div>
        <div aria-hidden className="ruler rise mt-12 md:mt-16" style={{ animationDelay: '560ms' }} />
      </header>

      <div className="divide-y divide-line">
        <Section
          n="01"
          kicker="Verification"
          scene="mechanism"
          title="We verify the track record"
          aside={
            <ProductWindow label="verify · chain">
              <div className="flex min-h-[72px] items-center">
                <MiniChain />
              </div>
            </ProductWindow>
          }
        >
          <p>
            A trader connects their Alpaca account and we read their full trade
            history straight from Alpaca&apos;s API. Nothing is self-reported. We hash
            each trade with SHA-256 and chain it to the one before it, so the record
            is append-only: change any past trade and every hash after it stops
            matching.
          </p>
          <p>
            Every so often we stamp the chain&apos;s root hash onto the Bitcoin
            blockchain through OpenTimestamps. After that, no trade in the history can
            be edited, removed, or invented without it showing. You don&apos;t have to
            take our word for any of it. Anyone can re-derive the chain and check it
            against the same root.
          </p>
          <p className="text-sm">
            Try it: open the{' '}
            <Link href="/t/demo-quantflow" className="font-medium text-accent-muted hover:underline">
              demo trader profile
            </Link>{' '}
            and click <em>Verify</em>. You&apos;ll see the full trade list, the chain
            root, and the path from any single trade up to the anchor.
          </p>
        </Section>

        <Section n="02" kicker="Custody" scene="proof" title="Your money stays in your account">
          <p>
            When you allocate to a trader, the money never leaves your own Alpaca
            account. There is no pooled fund, no custody risk, and no lock-up. You can
            withdraw or cut your allocation whenever you want, the same way you&apos;d
            close any other position.
          </p>
          <p>
            Sisul&apos;s role is narrow: we get limited authority to place trades in your
            account, just enough to mirror the trader&apos;s trades in proportion to
            what you&apos;ve allocated. We don&apos;t move cash, we don&apos;t change who
            owns the account, and we have no access to your assets beyond placing those
            trades.
          </p>
        </Section>

        <Section
          n="03"
          kicker="Licensing"
          scene="product"
          title="Traders work as sub-advisors under an RIA"
        >
          <p>
            At launch the platform itself is the Registered Investment Adviser.
            Individual traders work as <em>sub-advisors</em> under that umbrella, so
            they don&apos;t have to register as their own RIA or hold a Series 65. Our
            compliance program covers them.
          </p>
          <p>
            This is the part nobody else does. US platforms either make every manager
            become an RIA, which shuts out individual algo traders, or they run
            offshore. Neither works for a trader running a real edge on a $50K account.
            The sub-advisor structure does.
          </p>
          <p className="text-sm">
            We&apos;re pre-license today. Getting the RIA registered, or partnering
            under an existing one, is the gate before live trading. Everything else,
            verification, onboarding, the marketplace, already runs, and is how we
            prove the rest works before that gate opens.
          </p>
        </Section>

        <Section
          n="04"
          kicker="Fees"
          title="You pay on profits, or not at all"
          aside={
            <ProductWindow label="fees · profit-share">
              <MiniFeeBar />
            </ProductWindow>
          }
        >
          <p>
            A trader earns a default 20% of the profit they make for each investor.
            Sisul takes a cut of that, which is how the platform makes money, and the
            trader keeps the rest. No monthly subscription, no fee on the capital you
            allocate, no fee when you lose.
          </p>
          <p>
            Fees are high-watermark and counted per investor. You only pay on a new
            account high. After a drawdown the trader has to climb back to your prior
            high before any fee accrues again, so you never pay twice for the same
            gain.
          </p>
        </Section>

        <Section n="05" kicker="Accreditation" title="Accredited investors only">
          <p>
            SEC rules mean only accredited investors can take part at the size and risk
            this platform is built for. We check accreditation through a regulated third
            party (Parallel Markets) before any allocation goes live, and it has to be
            re-confirmed periodically.
          </p>
          <p className="text-sm">
            In the US you&apos;re generally accredited with $1M+ in net worth (not
            counting your home), or $200K+ in income ($300K with a spouse) in each of
            the last two years.
          </p>
        </Section>
      </div>

      {/* Coda: the confluence rings gather behind the waitlist push. */}
      <section data-scene="cta" className="border-t border-line">
        <Reveal stagger className="container-wide py-16 md:py-24">
          <div
            data-rv
            className="glass edge-glow group relative flex flex-col items-start justify-between gap-6 rounded-2xl border p-8 sm:flex-row sm:items-center md:p-10"
          >
            <CornerTicks />
            <div>
              <p className="kicker">Next</p>
              <p className="lede mt-3 text-xl text-ink">
                Want to be first when traders go live?
              </p>
            </div>
            <Button asChild size="lg" variant="primary">
              <Link href="/">Join the waitlist</Link>
            </Button>
          </div>
        </Reveal>
      </section>
    </article>
  );
}

/** One condition: drafting-register index column, answering prose column. */
function Section({
  n,
  kicker,
  title,
  scene,
  aside,
  children,
}: {
  n: string;
  kicker: string;
  title: string;
  scene?: string;
  aside?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section {...(scene ? { 'data-scene': scene } : {})}>
      <Reveal stagger className="container-wide grid gap-x-10 gap-y-8 py-14 md:grid-cols-12 md:py-20">
        <div className="md:col-span-4">
          <IndexKicker index={n}>{kicker}</IndexKicker>
          <h2
            data-rv
            style={rv(90)}
            className="display mt-4 text-balance text-2xl leading-snug text-ink md:text-[1.7rem]"
          >
            {title}
          </h2>
          {aside && (
            <div data-rv style={rv(320)} className="group relative mt-10 max-w-xs">
              <CornerTicks className="opacity-0 transition-opacity group-hover:opacity-100" />
              {aside}
            </div>
          )}
        </div>
        <div
          data-rv
          style={rv(180)}
          className="space-y-4 leading-relaxed text-ink-muted md:col-span-8 [&_p]:max-w-2xl"
        >
          {children}
        </div>
      </Reveal>
    </section>
  );
}
