import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';

export const metadata: Metadata = {
  title: 'About — tim',
  description:
    'Who built tim, why we are building it, and the principles we will not compromise on.',
};

export default function AboutPage() {
  return (
    <>
      <SiteHeader />
      <main className="flex-1">
        <article className="container-narrow py-16 md:py-20">
          <p className="label">About</p>
          <h1 className="display text-4xl md:text-5xl leading-[1.05] mt-4 text-ink max-w-2xl">
            A US trader on a $50K account with a real edge has nowhere to take it.
            We&apos;re building the place.
          </h1>
          <p className="mt-6 text-ink-muted leading-relaxed text-base md:text-lg max-w-2xl">
            tim connects algorithmic traders with accredited investors through separately
            managed accounts under an RIA umbrella. The talent exists. The capital exists.
            In the United States, the rail between them does not — so individual quants
            launch funds they can&apos;t afford, or grind prop-firm challenges, or post
            screenshots on Twitter. We think that&apos;s a verification and structuring
            problem, not a law of nature.
          </p>

          <Section title="The thesis">
            <p>
              Three trends collided in the last decade. (1) Retail brokers (Interactive
              Brokers, Alpaca, Schwab) opened APIs that let individual quants run real
              strategies on real capital — without a Bloomberg terminal or a hedge fund
              prime broker. (2) Verifiable compute primitives (cryptographic chains,
              public timestamping) made "this is my real track record" provable for the
              first time. (3) Reg 506(c) opened the door to public solicitation of
              accredited investors, with the bar at &quot;reasonable steps&quot; rather than
              &quot;personal relationship.&quot;
            </p>
            <p>
              The market should have built the platform that joins these three. It
              didn&apos;t. Darwinex did it for Europe; nobody did it for the US.
            </p>
          </Section>

          <Section title="What we will not compromise on">
            <ol className="list-decimal pl-6 space-y-3">
              <li>
                <strong>The chain is sacrosanct.</strong> Verification is the whole
                product. We never edit history. We never present synthetic data as real.
                The hash chain reads through to Bitcoin via OpenTimestamps and anyone
                can re-derive it without our cooperation.
              </li>
              <li>
                <strong>Custody stays with the investor.</strong> At launch, money
                lives in the investor&apos;s own brokerage account. We get execution
                authority. We never get custody. The investor can withdraw any day.
              </li>
              <li>
                <strong>Performance fees only.</strong> No 2-and-20. No flat
                subscription. Traders get a percentage of net profits on a high-watermark
                basis. The investor never pays twice for the same gain.
              </li>
              <li>
                <strong>Pre-license, no money moves.</strong> Period. We are not an RIA
                today. Until that&apos;s solved, every &quot;allocate&quot; CTA is a
                non-binding signal. The regulatory page makes this explicit.
              </li>
            </ol>
          </Section>

          <Section title="What we are building right now">
            <p>
              The verification engine, the marketplace, the trader and investor
              onboarding flows, the simulated mirror engine, and the operational
              tooling we need to run an actual SMA business at launch.
            </p>
            <p>
              In parallel: RIA partnership outreach and the Series 65 path. Both are
              required before any real capital moves; both are slower than software,
              which is why they&apos;re the gate.
            </p>
            <p>
              The roadmap that drives every commit lives in{' '}
              <code className="font-mono text-ink/80">docs/roadmap.md</code> in the
              repository. The regulatory position lives at{' '}
              <Link href="/legal/regulatory" className="text-accent hover:underline">
                /legal/regulatory
              </Link>
              . Security at{' '}
              <Link href="/legal/security" className="text-accent hover:underline">
                /legal/security
              </Link>
              . Verification primitives at{' '}
              <Link href="/how-it-works" className="text-accent hover:underline">
                /how-it-works
              </Link>
              .
            </p>
          </Section>

          <Section title="Contact">
            <p>
              For business / partnership / press, reach the team through the{' '}
              <Link href="/" className="text-accent hover:underline">
                waitlist form
              </Link>{' '}
              with a relevant note in the source field, and we&apos;ll route it. For
              security issues, see{' '}
              <Link href="/legal/security" className="text-accent hover:underline">
                /legal/security
              </Link>
              . Press materials live at{' '}
              <Link href="/press" className="text-accent hover:underline">
                /press
              </Link>
              .
            </p>
          </Section>

          <p className="mt-12 text-xs text-ink-subtle italic">
            tim is in pre-launch and pre-license. We are not currently a registered
            investment adviser and are not currently soliciting or accepting capital.
          </p>
        </article>
      </main>
      <SiteFooter />
    </>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-14 space-y-4 text-ink-muted leading-relaxed border-t border-line pt-10">
      <h2 className="text-xl md:text-2xl font-medium text-ink tracking-tight">{title}</h2>
      {children}
    </section>
  );
}
