import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';

export const metadata: Metadata = {
  title: 'About',
  description:
    'Who is building Sisul, why, and the things we won’t compromise on.',
};

export default function AboutPage() {
  return (
    <>
      <SiteHeader />
      <main id="main" className="relative flex-1">
        <article className="container-narrow py-16 md:py-24">
          <p className="kicker mb-4">About</p>
          <h1 className="display mt-2 max-w-2xl text-4xl leading-[1.05] text-ink md:text-5xl">
            A US trader on a $50K account with a real edge has nowhere to take it.
            We&apos;re building the place.
          </h1>
          <p className="mt-6 max-w-2xl text-lg leading-relaxed text-ink-muted">
            Sisul connects algorithmic traders with accredited investors through
            separately managed accounts under an RIA umbrella. There&apos;s no shortage
            of profitable traders, and no shortage of capital looking for returns. What
            the US is missing is a safe, legal rail between the two, so individual
            quants end up launching funds they can&apos;t afford, grinding prop-firm
            challenges, or posting screenshots on Twitter. We think that&apos;s a
            problem of verification and structure, not a fact of life.
          </p>

          <section className="mt-16">
            <h2 className="display text-2xl md:text-3xl font-bold text-ink tracking-tight">
              Why now
            </h2>
            <div className="mt-4 space-y-4 text-ink-muted leading-relaxed">
              <p>
                For most of the last decade this product couldn&apos;t have existed.
                Then retail brokers like Alpaca opened real APIs, so an individual quant
                could run a strategy on real capital without a prime broker or a
                Bloomberg terminal. Cryptographic chains and public timestamping turned
                &quot;this is my real track record&quot; from a claim into something you
                can prove. And SEC Rule 506(c) made it legal to publicly solicit
                accredited investors, as long as you take reasonable steps to verify
                them.
              </p>
              <p>
                Each of those removed a different blocker. With all of them gone, the
                platform that joins them should exist. In the US it still doesn&apos;t.
                Versions exist abroad; nobody has built the US one.
              </p>
            </div>
          </section>

          <section className="mt-16">
            <h2 className="display text-2xl md:text-3xl font-bold text-ink tracking-tight">
              What we won&apos;t compromise on
            </h2>
            <dl className="mt-6 divide-y divide-line border-y border-line">
              <Principle term="The chain is the product.">
                Verification is the whole point. We never edit history and we never show
                synthetic data as real. The hash chain reads through to Bitcoin via
                OpenTimestamps, and anyone can re-derive it without our help.
              </Principle>
              <Principle term="Custody stays with the investor.">
                At launch your money sits in your own brokerage account. We get
                permission to place trades, never custody, and you can withdraw any day.
              </Principle>
              <Principle term="Performance fees only.">
                No 2-and-20, no flat subscription. A trader earns a share of the profit
                they make you, on a high-watermark basis, so you never pay twice for the
                same gain.
              </Principle>
              <Principle term="Pre-license, no money moves.">
                We are not an RIA yet. Until that&apos;s solved, every &quot;allocate&quot;
                button is a non-binding signal, and the regulatory page says so in plain
                language.
              </Principle>
            </dl>
          </section>

          <section className="mt-16">
            <h2 className="display text-2xl md:text-3xl font-bold text-ink tracking-tight">
              What we&apos;re building right now
            </h2>
            <div className="mt-4 space-y-4 text-ink-muted leading-relaxed">
              <p>
                The verification engine, the marketplace, the trader and investor
                onboarding, the simulated mirror engine, and the operational tooling
                we&apos;d need to actually run an SMA business at launch.
              </p>
              <p>
                Alongside the software: RIA partnership conversations and the Series 65
                path. Both are required before any real money moves, and both are slower
                than shipping code, which is exactly why they&apos;re the gate.
              </p>
              <p>
                The roadmap that drives the work lives in{' '}
                <code className="font-mono text-ink/80">docs/roadmap.md</code>. The
                regulatory position is at{' '}
                <Link href="/legal/regulatory" className="text-accent-muted underline underline-offset-4 hover:text-ink">
                  /legal/regulatory
                </Link>
                , security at{' '}
                <Link href="/legal/security" className="text-accent-muted underline underline-offset-4 hover:text-ink">
                  /legal/security
                </Link>
                , and the verification details at{' '}
                <Link href="/how-it-works" className="text-accent-muted underline underline-offset-4 hover:text-ink">
                  /how-it-works
                </Link>
                .
              </p>
            </div>
          </section>

          <section className="mt-16">
            <h2 className="display text-2xl md:text-3xl font-bold text-ink tracking-tight">
              Contact
            </h2>
            <p className="mt-4 text-ink-muted leading-relaxed">
              For business, partnership, or press, reach us through the{' '}
              <Link href="/" className="text-accent-muted underline underline-offset-4 hover:text-ink">
                waitlist form
              </Link>{' '}
              with a note in the source field and we&apos;ll route it. For security
              issues, see{' '}
              <Link href="/legal/security" className="text-accent-muted underline underline-offset-4 hover:text-ink">
                /legal/security
              </Link>
              . Press materials are at{' '}
              <Link href="/press" className="text-accent-muted underline underline-offset-4 hover:text-ink">
                /press
              </Link>
              .
            </p>
          </section>

          <p className="mt-14 text-xs text-ink-subtle italic">
            Sisul is pre-launch and pre-license. We are not currently a registered
            investment adviser and are not soliciting or accepting capital.
          </p>
        </article>
      </main>
      <SiteFooter />
    </>
  );
}

function Principle({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1.5 py-5 sm:grid-cols-[14rem,1fr] sm:gap-6">
      <dt className="font-semibold tracking-tight text-ink">{term}</dt>
      <dd className="text-sm leading-relaxed text-ink-muted">{children}</dd>
    </div>
  );
}
