import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { loadPlatformStats } from '@/lib/traders';

export const metadata: Metadata = {
  title: 'Press kit — tim',
  description: 'Background, positioning, and reference numbers for journalists and partners.',
};

export default async function PressPage() {
  const stats = await loadPlatformStats();

  return (
    <>
      <SiteHeader />
      <main className="flex-1">
        <article className="container-narrow py-12 md:py-16">
          <p className="text-xs uppercase tracking-widest text-ink-subtle font-semibold">
            Press kit
          </p>
          <h1 className="display text-4xl md:text-5xl leading-[1.05] mt-3 text-ink">
            For journalists, partners, and analysts.
          </h1>
          <p className="mt-6 text-ink-muted leading-relaxed text-lg max-w-2xl">
            What follows is the short version of what tim is, what it is not, and the
            handful of numbers we have today. We&apos;d rather be conservative and
            correct than aspirational. If something here is wrong or out of date,
            please flag it.
          </p>

          <Section title="One-liner">
            <p className="text-ink text-lg">
              A capital marketplace for the algorithmic traders the US hedge funds
              won&apos;t take.
            </p>
          </Section>

          <Section title="Slightly longer">
            <p>
              tim is a pre-launch marketplace connecting profitable algorithmic traders
              with accredited US investors. Trades are cryptographically chain-verified
              (SHA-256, anchored to Bitcoin via OpenTimestamps), executed in separately
              managed accounts under an RIA umbrella, with performance fees only — no
              management fees, no lockup, no 2-and-20. The legal structure is
              SEC-friendly: SMA + sub-advisor, not pooled fund.
            </p>
          </Section>

          <Section title="Why it&apos;s timely">
            <p>
              Three conditions had to hold simultaneously for this product to exist
              today: retail brokers exposing APIs (IBKR), verifiable-compute primitives
              that let a track record be cryptographically proven (Bitcoin, OTS), and
              SEC Rule 506(c) permitting general solicitation of accredited investors
              with reasonable steps to verify status. All three are in place now;
              none of the existing US players combine them into a marketplace where an
              individual quant can list.
            </p>
          </Section>

          <Section title="Live platform numbers">
            <ul className="grid grid-cols-3 gap-px border-y border-line bg-line not-prose">
              <Stat label="Verified traders" value={stats.verifiedTraderCount.toLocaleString()} />
              <Stat label="Chain-linked trades" value={stats.chainTradeCount.toLocaleString()} />
              <Stat label="Bitcoin anchors" value={stats.anchorCount.toLocaleString()} />
            </ul>
            <p className="text-xs text-ink-subtle mt-3 italic">
              Numbers update live from the production database. Demo seed profiles are
              counted toward chain integrity but are marked as such in the UI.
            </p>
          </Section>

          <Section title="What we are not">
            <ul className="list-disc pl-6 space-y-2">
              <li>Not a registered investment adviser (yet — see /legal/regulatory).</li>
              <li>Not soliciting or accepting capital.</li>
              <li>
                Not a copy-trading signal newsletter — tim is a marketplace + SMA
                infrastructure, not a Substack.
              </li>
              <li>
                Not a hedge fund. We do not pool capital; each investor has their own
                brokerage account.
              </li>
              <li>
                Not a prop firm. Traders are not given simulated capital with payout
                contingencies; investors with real money mirror their real strategies.
              </li>
            </ul>
          </Section>

          <Section title="Comparable companies">
            <ul className="list-disc pl-6 space-y-2">
              <li>
                <strong>Darwinex</strong> (UK/EU) — closest in product shape;
                $432M+ allocated. Cannot legally serve US investors.
              </li>
              <li>
                <strong>Interactive Advisors</strong> (US) — closest US analogue. SEC
                RIA since 2008; ~68 curated portfolios. Every portfolio manager must
                be their own RIA, which excludes individual algo traders by design.
              </li>
              <li>
                <strong>Collective2</strong> (US) — signals newsletter, flat
                subscription, not capital allocation.
              </li>
              <li>
                <strong>Numerai</strong> — closer to a hedge fund consuming data-scientist
                signals than a marketplace of independent traders.
              </li>
            </ul>
          </Section>

          <Section title="Founder background &amp; reachability">
            <p>
              For founder background and direct contact, please reach via the{' '}
              <Link href="/" className="text-accent hover:underline">
                waitlist form
              </Link>{' '}
              with &quot;press&quot; in the source field. We respond same-week.
            </p>
          </Section>

          <Section title="Visual assets">
            <p>
              We don&apos;t have a polished brand kit yet. The wordmark you see in the
              header is set in Inter; the editorial display face is Fraunces. There
              is no logo mark intentionally — the chain &amp; hash motifs across the
              product do that work.
            </p>
          </Section>

          <p className="mt-12 text-xs text-ink-subtle italic">
            Last updated: {new Date().toISOString().slice(0, 10)}.
          </p>
        </article>
      </main>
      <SiteFooter />
    </>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-12 space-y-4 text-ink-muted leading-relaxed">
      <h2 className="text-2xl font-semibold text-ink tracking-tight">{title}</h2>
      {children}
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <li className="bg-canvas px-5 py-5">
      <p className="nums text-2xl font-medium text-ink leading-none tracking-tight">
        {value}
      </p>
      <p className="mt-2 text-xs text-ink-subtle">{label}</p>
    </li>
  );
}
