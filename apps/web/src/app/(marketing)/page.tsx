import Link from 'next/link';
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
      {/* Hero — terminal status block over a faint coordinate grid. */}
      <section className="relative overflow-hidden border-b border-line">
        <div className="term-grid pointer-events-none absolute inset-0 opacity-60" aria-hidden />
        <div className="container-wide relative pt-14 pb-16 md:pt-20 md:pb-20">
          <p className="kicker">SISUL // verified algorithmic trading</p>
          <h1 className="display mt-6 max-w-4xl text-[1.75rem] leading-[1.1] text-ink sm:text-[2.25rem] md:text-[2.75rem] lg:text-[3rem]">
            A marketplace for algorithmic traders who can&apos;t get into a hedge
            fund.
          </h1>
          <p className="mt-6 max-w-2xl text-base leading-relaxed text-ink-muted md:text-lg">
            We check a trader&apos;s real history against their brokerage and show
            it to accredited investors. Investors allocate inside their own
            accounts and mirror the trades. The trader only gets paid when the
            investor makes money.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button asChild size="lg" variant="primary">
              <Link href="/marketplace">
                Browse verified traders <span aria-hidden className="ml-0.5">›</span>
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/how-it-works">How verification works</Link>
            </Button>
          </div>

          {/* Live platform stats — a labeled terminal panel. */}
          <dl className="panel mt-14 max-w-3xl">
            <div className="grid grid-cols-3 divide-x divide-line">
              <Stat
                label="verified_traders"
                value={stats.verifiedTraderCount.toLocaleString()}
              />
              <Stat
                label="chain_linked_trades"
                value={stats.chainTradeCount.toLocaleString()}
              />
              <Stat label="btc_anchors" value={stats.anchorCount.toLocaleString()} />
            </div>
          </dl>

          <p className="mt-8 max-w-2xl font-mono text-xs leading-relaxed text-ink-subtle">
            Pre-launch. Sisul isn&apos;t a registered investment adviser yet, and
            we aren&apos;t soliciting or accepting capital.{' '}
            <Link
              href="/legal/regulatory"
              className="underline decoration-line underline-offset-4 hover:text-ink-muted"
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
              <p className="kicker mb-5">01 // the problem</p>
              <h2 className="display text-2xl leading-[1.15] text-ink md:text-[1.875rem]">
                Both sides are stuck with bad options.
              </h2>
              <p className="mt-6 leading-relaxed text-ink-muted">
                If you trade algorithmically and want to manage other people&apos;s
                money, your choices are bad. If you&apos;re an accredited investor
                who wants that kind of exposure, your choices are also bad. Here is
                what they actually are.
              </p>
              <p className="mt-4 leading-relaxed text-ink-muted">
                Interactive Advisors, the closest thing in the US, makes every
                portfolio manager register as their own RIA, which rules out
                individual algo traders. Darwinex does this in Europe and has
                allocated over $432M, but it can&apos;t legally take US investors.
              </p>
            </div>
            <div className="grid gap-10 sm:grid-cols-2 md:col-span-7">
              <ProblemList
                who="for_traders"
                items={[
                  ['Launch a hedge fund', '$200K–500K in legal fees'],
                  ['Become a licensed RIA', 'Years of compliance, then find clients yourself'],
                  ['Use a prop firm', '93% fail rate, simulated capital, payouts denied'],
                ]}
              />
              <ProblemList
                who="for_investors"
                items={[
                  ['Hedge fund', '2-and-20 fees, multi-year lockup, opaque'],
                  ['Find a trader on Twitter', 'No verified track record, no legal recourse'],
                ]}
              />
            </div>
          </div>
        </div>
      </section>

      {/* The four pieces. Numbered, terminal. The value props live here once. */}
      <section className="border-b border-line">
        <div className="container-wide py-24 md:py-28">
          <p className="kicker mb-5">02 // the system · 4 components</p>
          <h2 className="display max-w-3xl text-2xl leading-[1.15] text-ink md:text-[1.875rem]">
            None of the US platforms have all four.
          </h2>
          <p className="mt-5 max-w-2xl leading-relaxed text-ink-muted">
            Other US platforms have one or two of these. You need all four for
            this to be safe and worth doing.
          </p>
          <div className="mt-12 grid gap-x-16 gap-y-10 md:mt-14 md:grid-cols-2">
            <Foundation
              n="01"
              title="We verify the track record"
              body="We read a trader's full history from their broker and hash each trade into a chain. The chain's root is stamped onto Bitcoin through OpenTimestamps. Edit an old trade later and the chain breaks, visibly. You don't have to take our word for it: every profile has a Verify button that re-derives the whole thing."
            />
            <Foundation
              n="02"
              title="Your money stays in your account"
              body="When you allocate, the money stays in your own Alpaca brokerage account. It isn't pooled into a fund and there's no lock-up, so you can pull it out any day. Sisul only gets permission to place trades. That's the launch setup; pre-license, nothing is allocated yet."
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

      {/* The one external number — a slim, asymmetric callout, not a full band. */}
      <section className="border-b border-line">
        <div className="container-wide py-16">
          <p className="kicker mb-8">03 // market</p>
          <p className="max-w-2xl text-[15px] leading-relaxed text-ink-muted">
            We&apos;re pre-launch, so we won&apos;t show you customer logos or
            testimonials we don&apos;t have. What we can show you is how it&apos;s
            built, and one number from the market we&apos;re walking into.
          </p>
          <div className="mt-10 grid gap-8 md:grid-cols-12 md:items-end">
            <div className="md:col-span-4">
              <p className="nums display text-6xl leading-none text-ink md:text-7xl">
                $432M
              </p>
            </div>
            <div className="md:col-span-7">
              <p className="text-[15px] leading-relaxed text-ink-muted">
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
                  className="inline-flex items-center gap-1.5 font-mono text-sm text-ink underline decoration-line underline-offset-4 hover:text-ink-muted"
                >
                  {stats.sampleVerifiedSlug
                    ? 'Verify a live chain yourself'
                    : 'How verification works'}{' '}
                  <span aria-hidden>›</span>
                </Link>
                {stats.waitlistCount >= WAITLIST_DISPLAY_FLOOR && (
                  <span className="font-mono text-sm text-ink-subtle">
                    <span className="nums text-ink">
                      {stats.waitlistCount.toLocaleString()}
                    </span>{' '}
                    on the waitlist so far.
                  </span>
                )}
              </div>
            </div>
          </div>
          <p className="mt-8 max-w-2xl font-mono text-xs text-ink-subtle">
            The $432M is Darwinex&apos;s number, not ours. Sisul has allocated
            nothing. No real money moves here pre-license.
          </p>
        </div>
      </section>

      {/* Featured. */}
      {featured.length > 0 && (
        <section className="border-b border-line">
          <div className="container-wide py-20 md:py-24">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="max-w-2xl">
                <p className="kicker mb-4">04 // leaderboard · top of book</p>
                <h2 className="display text-xl leading-[1.2] text-ink md:text-2xl">
                  Ranked by risk-adjusted return
                </h2>
                <p className="mt-4 leading-relaxed text-ink-muted">
                  These profiles are seeded demos while real traders onboard, but
                  the chain is real and you can verify it yourself.
                </p>
              </div>
              <Link
                href="/marketplace"
                className="font-mono text-sm text-ink underline decoration-line underline-offset-4 hover:text-ink-muted"
              >
                full_marketplace ›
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
          <p className="kicker mb-10">05 // get started</p>
          <div className="grid gap-14 md:grid-cols-2 md:gap-20">
            <SplitColumn
              tag="traders"
              title="Get your real track record verified."
              body="Prove your edge now. Once Sisul is licensed, we handle the legal, compliance, and investor side for you. You just keep trading."
              fee="At launch you keep 20% of the profits. Today it's free; verification doesn't cost anything."
              cta="Join trader waitlist"
              persona="trader"
            />
            <SplitColumn
              tag="investors"
              title="Browse verified traders now."
              body="Sign non-binding letters of intent for the traders you'd back. Once Sisul is licensed, you can allocate from $10K, keep the money in your own brokerage, and watch every position in real time."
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
              <p className="kicker mb-5">06 // faq</p>
              <h2 className="display text-xl leading-[1.2] text-ink md:text-2xl">
                Common questions
              </h2>
              <p className="mt-5 text-sm leading-relaxed text-ink-muted">
                If yours isn&apos;t here, the{' '}
                <Link
                  href="/legal/regulatory"
                  className="underline decoration-line underline-offset-4 hover:text-ink"
                >
                  regulatory page
                </Link>{' '}
                covers the licensing position in detail.
              </p>
            </div>
            <div className="divide-y divide-line border-y border-line md:col-span-8">
              <FAQ
                q="Is my money safe?"
                a="Your money stays in your own Alpaca account. Sisul never holds it. You can withdraw or close positions whenever you want, the same way you would with any brokerage."
              />
              <FAQ
                q="How do you verify a trader's track record?"
                a="We read their full live execution history through Alpaca's API. Every trade is hashed and chained, so changing any past trade invalidates every hash after it. The chain's root is anchored to Bitcoin through OpenTimestamps."
              />
              <FAQ
                q="What's the fee structure?"
                a="Performance fees only. A trader earns a percentage of the profit they make for you (usually 15–25%), and Sisul takes a cut of that. There are no management fees and no fees on losses. It's high-watermark, so you never pay twice for the same gain."
              />
              <FAQ
                q="Do I need to be an accredited investor?"
                a="Yes. SEC rules require it for the size and risk profile this platform targets. Accredited investors are generally those with $1M+ net worth (excluding their primary residence) or $200K+ income for two years. We verify status through Parallel Markets."
              />
              <FAQ
                q="Is Sisul a registered investment adviser?"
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
          <div className="grid items-end gap-12 md:grid-cols-12">
            <div className="md:col-span-7">
              <p className="kicker mb-5">07 // status</p>
              <h2 className="display text-xl leading-[1.2] text-ink md:text-2xl">
                We&apos;re building this in the open.
              </h2>
              <p className="mt-5 max-w-xl leading-relaxed text-ink-muted">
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
    <div className="px-5 py-4">
      <dd className="nums text-2xl font-medium leading-none text-ink md:text-[1.75rem]">
        {value}
      </dd>
      <dt className="mt-2 font-mono text-[10px] uppercase tracking-[0.16em] text-ink-subtle">
        {label}
      </dt>
    </div>
  );
}

function ProblemList({ who, items }: { who: string; items: [string, string][] }) {
  return (
    <div>
      <p className="mb-4 font-mono text-[11px] uppercase tracking-[0.16em] text-ink-subtle">
        {who}
      </p>
      <ul className="divide-y divide-line border-y border-line">
        {items.map(([option, cost]) => (
          <li key={option} className="flex items-baseline justify-between gap-4 py-3.5">
            <span className="text-ink">{option}</span>
            <span className="text-right text-sm text-ink-muted">{cost}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Foundation({ n, title, body }: { n: string; title: string; body: string }) {
  return (
    <div className="grid grid-cols-[auto,1fr] gap-x-5">
      <span className="nums pt-1 text-sm text-accent">{n}</span>
      <div>
        <h3 className="font-mono text-base font-medium tracking-tight text-ink">{title}</h3>
        <p className="mt-2 text-[15px] leading-relaxed text-ink-muted">{body}</p>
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
      <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink-subtle">
        {tag}
      </p>
      <h3 className="display mt-3 text-xl leading-[1.2] text-ink md:text-[1.5rem]">
        {title}
      </h3>
      <p className="mt-4 leading-relaxed text-ink-muted">{body}</p>
      <p className="mt-4 border-l border-line pl-4 text-sm text-ink-subtle">{fee}</p>
      <div className="mt-7">
        <WaitlistForm defaultPersona={persona} source={`split_${persona}`} ctaLabel={cta} />
      </div>
    </div>
  );
}

function FAQ({ q, a }: { q: string; a: string }) {
  return (
    <div className="py-6 first:pt-0 last:pb-0">
      <h3 className="font-mono font-medium tracking-tight text-ink">{q}</h3>
      <p className="mt-3 max-w-2xl text-sm leading-relaxed text-ink-muted">{a}</p>
    </div>
  );
}
