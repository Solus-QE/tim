import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { loadPlatformStats } from '@/lib/traders';

export const metadata: Metadata = {
  title: 'Press kit',
  description: 'Background, positioning, and reference numbers for journalists and partners.',
};

export default async function PressPage() {
  const stats = await loadPlatformStats();

  return (
    <>
      <SiteHeader />
      <main id="main" className="flex-1">
        <article className="container-narrow py-16 md:py-24">
          <p className="label">Press kit</p>
          <h1 className="display text-2xl md:text-[2.5rem] leading-[1.1] mt-4 text-ink max-w-2xl">
            For journalists, partners, and analysts.
          </h1>
          <p className="mt-6 text-ink-muted leading-relaxed text-lg max-w-2xl">
            The short version of what Sisul is, what it isn&apos;t, and the few numbers we
            have today. We&apos;d rather be accurate than impressive. If anything here
            is wrong or out of date, please tell us.
          </p>

          <dl className="mt-14 divide-y divide-line border-y border-line">
            <Row label="One-liner">
              <p className="text-ink text-lg">
                A marketplace for algorithmic traders who can&apos;t get into a hedge
                fund.
              </p>
            </Row>

            <Row label="Slightly longer">
              <p>
                Sisul is a pre-launch marketplace connecting profitable algorithmic
                traders with accredited US investors. Trades are chain-verified (SHA-256,
                anchored to Bitcoin via OpenTimestamps) and run in separately managed
                accounts under an RIA umbrella, with performance fees only. No
                management fee, no lock-up, no 2-and-20. The structure is SMA plus
                sub-advisor, not a pooled fund.
              </p>
            </Row>

            <Row label="Why it’s timely">
              <p>
                It couldn&apos;t have launched a decade ago. Broker APIs (Alpaca),
                provable track records (Bitcoin timestamping), and the general-solicitation
                path SEC Rule 506(c) opened all had to be in place first. They are now,
                and none of the existing US players combine them into a marketplace an
                individual quant can actually list on.
              </p>
            </Row>

            <Row label="Live platform numbers">
              <ul className="grid grid-cols-3 gap-px border border-line bg-line">
                <Stat label="Verified traders" value={stats.verifiedTraderCount.toLocaleString()} />
                <Stat label="Chain-linked trades" value={stats.chainTradeCount.toLocaleString()} />
                <Stat label="Bitcoin anchors" value={stats.anchorCount.toLocaleString()} />
              </ul>
              <p className="text-xs text-ink-subtle mt-3 italic">
                Numbers update live from the production database. Demo seed profiles
                count toward chain integrity but are marked as demos in the UI.
              </p>
            </Row>

            <Row label="What we are not">
              <ul className="space-y-2">
                <li>Not a registered investment adviser yet (see /legal/regulatory).</li>
                <li>Not soliciting or accepting capital.</li>
                <li>
                  Not a copy-trading signal newsletter. Sisul is a marketplace plus SMA
                  infrastructure, not a Substack.
                </li>
                <li>
                  Not a hedge fund. We don&apos;t pool capital; each investor keeps their
                  own brokerage account.
                </li>
                <li>
                  Not a prop firm. Traders aren&apos;t handed simulated capital with payout
                  contingencies; investors mirror real strategies with real money.
                </li>
              </ul>
            </Row>

            <Row label="Comparable companies">
              <ul className="space-y-2">
                <li>
                  <strong className="text-ink">Copy-trading platforms</strong> (UK/EU):
                  closest in product shape, but they can&apos;t legally serve US investors.
                </li>
                <li>
                  <strong className="text-ink">Interactive Advisors</strong> (US): closest
                  US analogue. SEC RIA since 2008, ~68 curated portfolios. Every portfolio
                  manager has to be their own RIA, which excludes individual algo traders
                  by design.
                </li>
                <li>
                  <strong className="text-ink">Collective2</strong> (US): a signals
                  newsletter on a flat subscription, not capital allocation.
                </li>
                <li>
                  <strong className="text-ink">Numerai</strong>: closer to a hedge fund
                  consuming data-scientist signals than a marketplace of independent
                  traders.
                </li>
              </ul>
            </Row>

            <Row label="Founder &amp; contact">
              <p>
                For founder background and direct contact, reach us through the{' '}
                <Link href="/" className="text-accent-muted underline underline-offset-4 hover:text-ink">
                  waitlist form
                </Link>{' '}
                with &quot;press&quot; in the source field. We respond same-week.
              </p>
            </Row>

            <Row label="Visual assets">
              <p>
                There&apos;s no polished brand kit yet. The look is clean enterprise:
                headlines in Schibsted Grotesk, body and UI in Instrument Sans, numeric
                data in DM Mono. Warm white surfaces, hairline borders, one vivid orange
                accent on pill buttons and links, and warm near-black panels. The
                wordmark is set in the display face; there&apos;s no logo mark on
                purpose. The chain and hash motifs across the product do that work.
              </p>
            </Row>
          </dl>

          <p className="mt-12 text-xs text-ink-subtle italic">
            Last updated: {new Date().toISOString().slice(0, 10)}.
          </p>
        </article>
      </main>
      <SiteFooter />
    </>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-2 py-6 md:grid-cols-[11rem,1fr] md:gap-8">
      <dt className="label md:pt-1">{label}</dt>
      <dd className="space-y-3 text-ink-muted leading-relaxed">{children}</dd>
    </div>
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
