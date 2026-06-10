import Link from 'next/link';
import type { Metadata } from 'next';
import { Button } from '@/components/ui/button';

export const metadata: Metadata = {
  title: 'How it works',
  description:
    'How Sisul verifies a trader’s track record, keeps investor money in the investor’s own account, and charges performance fees only, under an RIA umbrella.',
};

export default function HowItWorksPage() {
  return (
    <article className="relative">
      <div className="container-wide py-16 md:py-24">
      <header className="max-w-3xl">
        <p className="kicker mb-4">How it works</p>
        <h1 className="display text-4xl leading-[1.05] text-ink md:text-5xl">
          Five conditions, all true at once.
        </h1>
        <p className="mt-6 text-lg leading-relaxed text-ink-muted">
          For an individual algorithmic trader to manage other people&apos;s money in
          the US, legally, with a track record anyone can check, a few things all
          have to be true at once. Here is each one, and how we handle it.
        </p>
      </header>

      <div className="mt-16 md:mt-20 divide-y divide-line border-t border-line">
        <Section n="01" title="We verify the track record">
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

        <Section n="02" title="Your money stays in your account">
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

        <Section n="03" title="Traders work as sub-advisors under an RIA">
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

        <Section n="04" title="You pay on profits, or not at all">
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

        <Section n="05" title="Accredited investors only">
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

      <div className="mt-16 flex flex-col items-start justify-between gap-5 rounded-2xl border border-line bg-canvas-card p-8 shadow-soft sm:flex-row sm:items-center md:mt-20">
        <p className="lede text-xl text-ink">
          Want to be first when traders go live?
        </p>
        <Button asChild size="lg" variant="primary">
          <Link href="/">Join the waitlist</Link>
        </Button>
      </div>
      </div>
    </article>
  );
}

function Section({
  n,
  title,
  children,
}: {
  n: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="grid gap-x-10 gap-y-4 py-10 md:grid-cols-12 md:py-12">
      <div className="md:col-span-4">
        <div className="flex items-baseline gap-4">
          <span className="display text-3xl text-accent-muted">{n}</span>
          <h2 className="display text-xl leading-snug text-ink">{title}</h2>
        </div>
      </div>
      <div className="space-y-4 leading-relaxed text-ink-muted md:col-span-8 [&_p]:max-w-2xl">
        {children}
      </div>
    </section>
  );
}
