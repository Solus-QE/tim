import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { WaitlistForm } from '@/components/waitlist-form';
import { TraderCard } from '@/components/trader-card';
import {
  loadVerifiedTraderCards,
  loadPlatformStats,
  sortTraders,
  WAITLIST_DISPLAY_FLOOR,
} from '@/lib/traders';

export default async function LandingPage() {
  const [traders, stats] = await Promise.all([
    loadVerifiedTraderCards(),
    loadPlatformStats(),
  ]);
  const featured = sortTraders(traders, 'sharpe').slice(0, 3);

  return (
    <>
      {/* Hero. */}
      <section className="border-b border-line">
        <div className="container-wide pt-20 pb-16 md:pt-28 md:pb-20">
          <h1 className="display text-[2.5rem] sm:text-[3.25rem] md:text-[4rem] lg:text-[4.75rem] leading-[1.02] text-ink max-w-4xl">
            A marketplace for algorithmic traders who can&apos;t get into a hedge
            fund.
          </h1>
          <p className="mt-7 text-ink-muted max-w-2xl leading-relaxed text-base md:text-lg">
            We check a trader&apos;s real history against their brokerage and show
            it to accredited investors. Investors allocate inside their own
            accounts and mirror the trades. The trader only gets paid when the
            investor makes money.
          </p>
          <div className="mt-9 flex flex-col sm:flex-row gap-3">
            <Button asChild size="lg" variant="primary">
              <Link href="/marketplace">
                Browse verified traders <ArrowRight className="ml-0.5 h-4 w-4" />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/how-it-works">How verification works</Link>
            </Button>
          </div>

          {/* Live platform stats. Inline metadata row, no card chrome. */}
          <dl className="mt-16 border-t border-line max-w-3xl">
            <div className="grid grid-cols-3 divide-x divide-line">
              <Stat
                label="Verified traders"
                value={stats.verifiedTraderCount.toLocaleString()}
              />
              <Stat
                label="Chain-linked trades"
                value={stats.chainTradeCount.toLocaleString()}
              />
              <Stat label="Bitcoin anchors" value={stats.anchorCount.toLocaleString()} />
            </div>
          </dl>

          <p className="mt-10 text-xs text-ink-subtle max-w-2xl italic">
            Pre-launch. tim isn&apos;t a registered investment adviser yet, and
            we aren&apos;t soliciting or accepting capital.{' '}
            <Link
              href="/legal/regulatory"
              className="not-italic underline underline-offset-4 decoration-line hover:text-ink-muted"
            >
              Read the regulatory status
            </Link>
            .
          </p>
        </div>
      </section>

      {/* The gap — the bad options on both sides, with a plain comparison. */}
      <section className="border-b border-line">
        <div className="container-wide py-20 md:py-24">
          <div className="grid gap-14 md:grid-cols-12">
            <div className="md:col-span-5">
              <h2 className="display text-3xl md:text-[2.5rem] leading-[1.1] text-ink">
                Both sides are stuck with bad options.
              </h2>
              <p className="mt-6 text-ink-muted leading-relaxed">
                If you trade algorithmically and want to manage other people&apos;s
                money, your choices are bad. If you&apos;re an accredited investor
                who wants that kind of exposure, your choices are also bad. Here is
                what they actually are.
              </p>
              <p className="mt-4 text-ink-muted leading-relaxed">
                Interactive Advisors, the closest thing in the US, makes every
                portfolio manager register as their own RIA, which rules out
                individual algo traders. Darwinex does this in Europe and has
                allocated over $432M, but it can&apos;t legally take US investors.
              </p>
            </div>
            <div className="md:col-span-7 grid gap-10 sm:grid-cols-2">
              <ProblemList
                who="For traders"
                items={[
                  ['Launch a hedge fund', '$200K–500K in legal fees'],
                  ['Become a licensed RIA', 'Years of compliance, then find clients yourself'],
                  ['Use a prop firm', '93% fail rate, simulated capital, payouts denied'],
                ]}
              />
              <ProblemList
                who="For investors"
                items={[
                  ['Hedge fund', '2-and-20 fees, multi-year lockup, opaque'],
                  ['Find a trader on Twitter', 'No verified track record, no legal recourse'],
                ]}
              />
            </div>
          </div>
        </div>
      </section>

      {/* The four pieces. Numbered, editorial. This is the substantive section —
          the value props live here once, not twice. */}
      <section className="border-b border-line">
        <div className="container-wide py-24 md:py-28">
          <h2 className="display text-3xl md:text-[2.5rem] leading-[1.1] text-ink max-w-3xl">
            The four pieces.
          </h2>
          <p className="mt-5 text-ink-muted max-w-2xl leading-relaxed">
            Other US platforms have one or two of these. None have all four. You
            need all four for this to be safe and worth doing.
          </p>
          <div className="mt-14 md:mt-16 grid gap-x-16 gap-y-12 md:grid-cols-2">
            <Foundation
              n="01"
              title="We verify the track record"
              body="We read a trader's full history from their broker and hash each trade into a chain. The chain's root is stamped onto Bitcoin through OpenTimestamps. Edit an old trade later and the chain breaks, visibly. You don't have to take our word for it: every profile has a Verify button that re-derives the whole thing."
            />
            <Foundation
              n="02"
              title="Your money stays in your account"
              body="When you allocate, the money stays in your own Alpaca brokerage account. It isn't pooled into a fund and there's no lock-up, so you can pull it out any day. tim only gets permission to place trades. That's the launch setup; pre-license, nothing is allocated yet."
            />
            <Foundation
              n="03"
              title="Your account follows the trader"
              body="When the trader buys, your account buys the same thing, scaled to your size, within milliseconds. That's how it runs live. Today the same code runs it as a simulation over the verified history, so nothing about the math changes on launch day."
            />
            <Foundation
              n="04"
              title="You pay on profits, or not at all"
              body="There's no subscription and no management fee. A trader earns a cut of the profit they make you, and only on new account highs, so a drawdown and recovery never costs you twice for the same gain. If the account loses money, you pay nothing. Fees start only once real allocations are live."
            />
          </div>
        </div>
      </section>

      {/* The one external number — a slim, asymmetric callout, not a full band.
          We're pre-launch, so this is a market fact, explicitly not a tim metric. */}
      <section className="border-b border-line">
        <div className="container-wide py-16">
          <p className="text-ink-muted leading-relaxed text-[15px] max-w-2xl">
            We&apos;re pre-launch, so we won&apos;t show you customer logos or
            testimonials we don&apos;t have. What we can show you is how it&apos;s
            built, and one number from the market we&apos;re walking into.
          </p>
          <div className="mt-10 grid gap-8 md:grid-cols-12 md:items-end">
            <div className="md:col-span-4">
              <p className="display text-6xl md:text-7xl leading-none text-ink nums">
                $432M
              </p>
            </div>
            <div className="md:col-span-7">
              <p className="text-ink-muted leading-relaxed text-[15px]">
                Darwinex has routed more than that to individual traders in Europe
                through a regulated marketplace. The model works. It just
                can&apos;t legally take US money, and nobody has built the US
                version. That&apos;s why we&apos;re doing this.
              </p>
              <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2">
                <Link
                  href={
                    stats.sampleVerifiedSlug
                      ? `/verify/${stats.sampleVerifiedSlug}`
                      : '/how-it-works'
                  }
                  className="inline-flex items-center gap-1.5 text-sm text-ink underline underline-offset-4 decoration-line hover:text-ink-muted"
                >
                  {stats.sampleVerifiedSlug
                    ? 'Verify a live chain yourself'
                    : 'How verification works'}{' '}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                {stats.waitlistCount >= WAITLIST_DISPLAY_FLOOR && (
                  <span className="text-sm text-ink-subtle">
                    <span className="nums text-ink">
                      {stats.waitlistCount.toLocaleString()}
                    </span>{' '}
                    on the waitlist so far.
                  </span>
                )}
              </div>
            </div>
          </div>
          <p className="mt-8 text-xs text-ink-subtle max-w-2xl">
            The $432M is Darwinex&apos;s number, not ours. tim has allocated
            nothing. No real money moves here pre-license.
          </p>
        </div>
      </section>

      {/* Featured. */}
      {featured.length > 0 && (
        <section className="border-b border-line">
          <div className="container-wide py-20 md:py-24">
            <div className="flex items-end justify-between gap-4 flex-wrap">
              <div className="max-w-2xl">
                <h2 className="display text-2xl md:text-[1.875rem] leading-[1.15] text-ink">
                  Top of the leaderboard
                </h2>
                <p className="mt-4 text-ink-muted leading-relaxed">
                  Ranked by risk-adjusted return. These profiles are seeded demos
                  while real traders onboard, but the chain is real and you can
                  verify it yourself.
                </p>
              </div>
              <Link
                href="/marketplace"
                className="text-ink hover:text-ink-muted text-sm underline underline-offset-4 decoration-line"
              >
                Full marketplace →
              </Link>
            </div>
            <div className="mt-12 grid gap-5 md:grid-cols-3">
              {featured.map((t) => (
                <TraderCard key={t.publicSlug} trader={t} />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Two columns — one for each side of the marketplace. */}
      <section className="border-b border-line">
        <div className="container-wide py-24 md:py-28">
          <div className="grid gap-14 md:gap-20 md:grid-cols-2">
            <SplitColumn
              tag="Traders"
              title="Get your real track record verified."
              body="Prove your edge now. Once tim is licensed, we handle the legal, compliance, and investor side for you. You just keep trading."
              fee="At launch you keep 20% of the profits. Today it's free; verification doesn't cost anything."
              cta="Join trader waitlist"
              persona="trader"
            />
            <SplitColumn
              tag="Investors"
              title="Browse verified traders now."
              body="Sign non-binding letters of intent for the traders you'd back. Once tim is licensed, you can allocate from $10K, keep the money in your own brokerage, and watch every position in real time."
              fee="At launch you pay performance fees on real gains. Today, no money moves at all."
              cta="Join investor waitlist"
              persona="investor"
            />
          </div>
        </div>
      </section>

      {/* FAQ. */}
      <section className="border-b border-line">
        <div className="container-wide py-24 md:py-28">
          <div className="grid gap-14 md:grid-cols-12">
            <div className="md:col-span-4">
              <h2 className="display text-2xl md:text-[1.875rem] leading-[1.15] text-ink">
                Common questions
              </h2>
              <p className="mt-5 text-ink-muted text-sm leading-relaxed">
                If yours isn&apos;t here, the{' '}
                <Link
                  href="/legal/regulatory"
                  className="underline underline-offset-4 decoration-line hover:text-ink"
                >
                  regulatory page
                </Link>{' '}
                covers the licensing position in detail.
              </p>
            </div>
            <div className="md:col-span-8 divide-y divide-line border-y border-line">
              <FAQ
                q="Is my money safe?"
                a="Your money stays in your own Alpaca account. tim never holds it. You can withdraw or close positions whenever you want, the same way you would with any brokerage."
              />
              <FAQ
                q="How do you verify a trader's track record?"
                a="We read their full live execution history through Alpaca's API. Every trade is hashed and chained, so changing any past trade invalidates every hash after it. The chain's root is anchored to Bitcoin through OpenTimestamps."
              />
              <FAQ
                q="What's the fee structure?"
                a="Performance fees only. A trader earns a percentage of the profit they make for you (usually 15–25%), and tim takes a cut of that. There are no management fees and no fees on losses. It's high-watermark, so you never pay twice for the same gain."
              />
              <FAQ
                q="Do I need to be an accredited investor?"
                a="Yes. SEC rules require it for the size and risk profile this platform targets. Accredited investors are generally those with $1M+ net worth (excluding their primary residence) or $200K+ income for two years. We verify status through Parallel Markets."
              />
              <FAQ
                q="Is tim a registered investment adviser?"
                a="Not yet. We're pre-launch and pre-license. We're pursuing either direct SEC/state registration or a sub-advisor arrangement under an existing RIA umbrella. Until that's done, no real money moves through the platform."
              />
              <FAQ
                q="What if a trader stops performing?"
                a="You can reduce or withdraw your allocation whenever you want. Per-investor stop-loss limits are enforced at the brokerage layer, and we can revoke a trader's access immediately if there's any sign of manipulation or a breach of agreement."
              />
            </div>
          </div>
        </div>
      </section>

      {/* Closing. */}
      <section>
        <div className="container-wide py-20 md:py-24">
          <div className="grid gap-12 md:grid-cols-12 items-end">
            <div className="md:col-span-7">
              <h2 className="display text-2xl md:text-[1.875rem] leading-[1.15] text-ink">
                We&apos;re building this in the open.
              </h2>
              <p className="mt-5 text-ink-muted leading-relaxed max-w-xl">
                We&apos;re pre-revenue and pre-license. What works today: the
                verification engine and the first verified profiles. What&apos;s
                next: real traders, an RIA partnership, and live trading.
              </p>
            </div>
            <div className="md:col-span-5">
              <WaitlistForm defaultPersona="investor" source="footer" />
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="px-5 py-5 first:pl-0">
      <dd className="nums text-3xl md:text-[2.25rem] font-medium text-ink leading-none tracking-tight">
        {value}
      </dd>
      <dt className="mt-3 text-xs text-ink-subtle">{label}</dt>
    </div>
  );
}

function ProblemList({ who, items }: { who: string; items: [string, string][] }) {
  return (
    <div>
      <p className="text-sm text-ink-subtle italic mb-4">{who}</p>
      <ul className="divide-y divide-line border-y border-line">
        {items.map(([option, cost]) => (
          <li key={option} className="py-3.5 flex justify-between items-baseline gap-4">
            <span className="text-ink">{option}</span>
            <span className="text-sm text-ink-muted text-right">{cost}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Foundation({ n, title, body }: { n: string; title: string; body: string }) {
  return (
    <div className="grid grid-cols-[auto,1fr] gap-x-5">
      <span className="nums text-ink-subtle text-sm pt-0.5">{n}</span>
      <div>
        <h3 className="text-lg font-medium tracking-tight text-ink">{title}</h3>
        <p className="mt-2 text-ink-muted leading-relaxed text-[15px]">{body}</p>
      </div>
    </div>
  );
}

function SplitColumn({
  tag,
  title,
  body,
  fee,
  cta,
  persona,
}: {
  tag: string;
  title: string;
  body: string;
  fee: string;
  cta: string;
  persona: 'trader' | 'investor';
}) {
  return (
    <div>
      <p className="text-sm text-ink-subtle italic">{tag}</p>
      <h3 className="display mt-3 text-2xl md:text-[1.75rem] leading-[1.15] text-ink">
        {title}
      </h3>
      <p className="mt-4 text-ink-muted leading-relaxed">{body}</p>
      <p className="mt-4 text-sm text-ink-subtle border-l border-line pl-4">{fee}</p>
      <div className="mt-7">
        <WaitlistForm defaultPersona={persona} source={`split_${persona}`} ctaLabel={cta} />
      </div>
    </div>
  );
}

function FAQ({ q, a }: { q: string; a: string }) {
  return (
    <div className="py-6 first:pt-0 last:pb-0">
      <h3 className="font-medium text-ink tracking-tight">{q}</h3>
      <p className="mt-3 text-sm text-ink-muted leading-relaxed max-w-2xl">{a}</p>
    </div>
  );
}
