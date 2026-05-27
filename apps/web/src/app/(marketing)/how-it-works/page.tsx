import Link from 'next/link';
import type { Metadata } from 'next';
import { Button } from '@/components/ui/button';

export const metadata: Metadata = {
  title: 'How it works',
  description:
    'tim uses separately managed accounts under a registered investment adviser umbrella. Cryptographic track-record verification, performance-fee-only model, IBKR-native execution.',
};

export default function HowItWorksPage() {
  return (
    <article className="container-narrow py-16 md:py-20">
      <header className="mb-14 md:mb-16">
        <span className="label">How it works</span>
        <h1 className="display text-3xl md:text-5xl mt-3 leading-[1.05] text-ink">
          Verified track records, separately managed accounts, performance fees only.
        </h1>
        <p className="mt-6 text-ink-muted leading-relaxed text-base md:text-lg max-w-2xl">
          tim is built on three pieces of infrastructure that, combined, make a regulated
          capital-allocation marketplace possible for individual algorithmic traders for the
          first time in the US.
        </p>
      </header>

      <Section
        n={1}
        title="Cryptographic track record verification"
        body={
          <>
            <p>
              Every trader connects their Interactive Brokers account. We read their full
              live execution history through the IBKR API — no self-reported performance.
              Each trade is hashed with SHA-256 and chained to the prior trade&apos;s hash,
              forming an append-only ledger that&apos;s mathematically tamper-evident.
            </p>
            <p>
              The chain&apos;s root hash is periodically anchored to the Bitcoin blockchain
              via OpenTimestamps. Anyone — us, the trader, an investor, a third party — can
              independently re-derive the chain and confirm it commits to the same root.
              Once anchored, no historical trade can be retroactively edited, removed, or
              fabricated without the verifier noticing.
            </p>
            <p className="text-sm text-ink-muted">
              Try it: open the{' '}
              <Link href="/t/demo-quantflow" className="text-accent hover:underline">
                demo trader profile
              </Link>{' '}
              and click <em>Verify</em>. You&apos;ll see the full trade list, the chain
              root, and the path from any trade up to the anchor.
            </p>
          </>
        }
      />

      <Section
        n={2}
        title="Separately managed accounts (SMAs), not a fund"
        body={
          <>
            <p>
              When an investor allocates to a trader, the money never leaves the
              investor&apos;s own IBKR brokerage account. There is no pooled fund. No
              custody risk. No lockups. The investor can withdraw or reduce their
              allocation at any time, the same way they would close any other brokerage
              position.
            </p>
            <p>
              tim&apos;s role is operational: we receive limited trading authority
              (limited power of attorney) over the investor&apos;s account, just enough to
              mirror trades from the trader&apos;s account in proportion to the
              investor&apos;s allocated capital. Nothing else. We do not move cash, change
              account ownership, or have any access to assets beyond execution.
            </p>
          </>
        }
      />

      <Section
        n={3}
        title="Sub-advisor model under an RIA umbrella"
        body={
          <>
            <p>
              The platform itself is (or will be, at launch) a Registered Investment
              Adviser. Individual traders operate as <em>sub-advisors</em> under that
              umbrella — they don&apos;t need to register independently as an RIA, and they
              don&apos;t need a Series 65 license. The platform&apos;s compliance program
              covers them.
            </p>
            <p>
              This is the structural innovation. Existing US platforms either require every
              portfolio manager to be an RIA (which excludes individual algorithmic
              traders), or operate offshore. Neither serves the trader on a $50K account
              with a real edge. The sub-advisor model does.
            </p>
            <p className="text-sm text-ink-muted">
              We are pre-license today. The RIA registration (or an umbrella partnership)
              is the gating step before live trading. Everything else — verification,
              onboarding, the marketplace — can run and be validated before that point, and
              already is.
            </p>
          </>
        }
      />

      <Section
        n={4}
        title="Performance fees only, high-watermark"
        body={
          <>
            <p>
              Traders earn a default 20% of profits they generate for each investor. tim
              takes a cut of that performance fee (the platform&apos;s primary revenue) and
              the trader keeps the rest. There are no flat monthly subscriptions, no
              management fees on capital, no fees on losses.
            </p>
            <p>
              Performance is measured on a per-investor high-watermark basis. An investor
              only pays a fee on <em>new</em> account highs. After a drawdown, the trader
              must first earn back to the prior high before performance fees re-accrue. The
              investor never double-pays for the same gain.
            </p>
          </>
        }
      />

      <Section
        n={5}
        title="Accredited investors only"
        body={
          <>
            <p>
              SEC rules: only accredited investors can participate at the size and risk
              profile this platform targets. We verify accreditation through a regulated
              third party (Parallel Markets) before any allocation goes live. Verification
              must be re-confirmed periodically per SEC requirements.
            </p>
            <p className="text-sm text-ink-muted">
              An accredited investor in the US is generally someone with $1M+ net worth
              (excluding primary residence), or $200K+ income ($300K joint) for two
              consecutive years.
            </p>
          </>
        }
      />

      <div className="mt-20 border-t border-line pt-10 flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
        <p className="text-lg text-ink-muted">
          Want to be first when traders go live?
        </p>
        <Button asChild size="lg">
          <Link href="/">Join the waitlist</Link>
        </Button>
      </div>
    </article>
  );
}

function Section({ n, title, body }: { n: number; title: string; body: React.ReactNode }) {
  return (
    <section className="mb-14 last:mb-0">
      <div className="flex items-baseline gap-4 mb-4">
        <span className="nums text-ink-subtle text-sm tracking-wider">0{n}</span>
        <h2 className="text-xl md:text-2xl font-medium tracking-tight text-ink">{title}</h2>
      </div>
      <div className="prose-tim space-y-4 text-ink-muted leading-relaxed [&_p]:my-3 pl-10">
        {body}
      </div>
    </section>
  );
}
