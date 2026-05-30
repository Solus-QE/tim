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
            A capital marketplace for the algorithmic traders the hedge funds
            won&apos;t take.
          </h1>
          <p className="mt-7 text-ink-muted max-w-2xl leading-relaxed text-base md:text-lg">
            Verified track records. Separately managed accounts. Performance fees only.
            Built for accredited US investors who want algorithmic exposure without the
            two-and-twenty.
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
            Pre-launch. tim is not currently a registered investment adviser, not
            soliciting or accepting capital.{' '}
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

      {/* The gap — long-form paragraph + tabular comparison. No eyebrow. */}
      <section className="border-b border-line">
        <div className="container-wide py-24 md:py-28">
          <div className="grid gap-14 md:grid-cols-12">
            <div className="md:col-span-5">
              <h2 className="display text-3xl md:text-[2.5rem] leading-[1.1] text-ink">
                The talent and the capital both exist.{' '}
                <span className="text-ink-muted">The bridge doesn&apos;t.</span>
              </h2>
              <p className="mt-6 text-ink-muted leading-relaxed">
                A profitable algorithmic trader has three impossible options for managing
                outside capital. An accredited investor who wants quantitative exposure
                has two equally bad ones. Both sides know it. Nobody has fixed it in the
                US.
              </p>
              <p className="mt-4 text-ink-muted leading-relaxed">
                The closest analogue, Interactive Advisors, gates every portfolio manager
                behind their own RIA registration — which excludes individual algo
                traders by design. The European answer, Darwinex, has allocated north of
                $432M but can&apos;t legally serve US investors at all.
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

      {/* The four pieces. Numbered, editorial. No eyebrow. */}
      <section className="border-b border-line">
        <div className="container-wide py-24 md:py-28">
          <h2 className="display text-3xl md:text-[2.5rem] leading-[1.1] text-ink max-w-3xl">
            Four foundations everyone else is missing.
          </h2>
          <p className="mt-5 text-ink-muted max-w-2xl leading-relaxed">
            Other US platforms have one or two. None have all four together. The
            combination — verification, custody, execution, fee model — is the product.
          </p>
          <div className="mt-14 md:mt-16 grid gap-x-16 gap-y-12 md:grid-cols-2">
            <Foundation
              n="01"
              title="Cryptographic track records"
              body="Every trade SHA-256 chained, every batch root anchored to Bitcoin via OpenTimestamps. Retroactive edits are mathematically detectable. Anyone can independently re-derive the chain and confirm — /verify/[trader] exists for this."
            />
            <Foundation
              n="02"
              title="Your money stays your money"
              body="Allocations run as separately managed accounts in your own IBKR brokerage — no pooling, no fund, withdraw any day. The platform receives execution authority only, never custody. This is the launch structure; pre-license, nothing is allocated yet."
            />
            <Foundation
              n="03"
              title="Real-time mirror execution"
              body="When the trader buys, your account buys in proportion within milliseconds. That is the live path. Today the same engine runs it as a simulation against the verified history, so the math is identical the day it goes live."
            />
            <Foundation
              n="04"
              title="Performance fees only"
              body="No flat subscription, no management fee on capital, nothing charged on losses. Traders earn a share of profits on a high-watermark basis — you never pay twice for the same gain. Fees accrue only once real allocations are live."
            />
          </div>
        </div>
      </section>

      {/* Why this is trustworthy — structural trust signals, no testimonials,
          no logos, no manufactured traction. Each claim is either a property
          of how the platform is built or a sourced market fact. */}
      <section className="border-b border-line">
        <div className="container-wide py-24 md:py-28">
          <div className="grid gap-14 md:grid-cols-12">
            <div className="md:col-span-4">
              <h2 className="display text-3xl md:text-[2.5rem] leading-[1.1] text-ink">
                Why you can trust this before you trust us.
              </h2>
              <p className="mt-5 text-ink-muted leading-relaxed text-sm">
                We&apos;re pre-launch, so we&apos;re not going to show you logos
                or testimonials we don&apos;t have. Instead, here&apos;s what is
                structurally true about how the platform is built — and one fact
                about the market we&apos;re entering.
              </p>
              {stats.sampleVerifiedSlug ? (
                <Link
                  href={`/verify/${stats.sampleVerifiedSlug}`}
                  className="mt-6 inline-flex items-center gap-1.5 text-sm text-ink underline underline-offset-4 decoration-line hover:text-ink-muted"
                >
                  Independently verify a live chain{' '}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              ) : (
                <Link
                  href="/how-it-works"
                  className="mt-6 inline-flex items-center gap-1.5 text-sm text-ink underline underline-offset-4 decoration-line hover:text-ink-muted"
                >
                  How verification works <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              )}
            </div>
            <div className="md:col-span-8 grid gap-px bg-line border border-line sm:grid-cols-2">
              <TrustSignal
                title="Track records are cryptographically verified"
                body="Every trade is SHA-256 chained and each batch root is anchored to Bitcoin via OpenTimestamps. A retroactive edit breaks the chain and is mathematically detectable — by anyone, not just us."
              />
              <TrustSignal
                title="Your capital never leaves your brokerage"
                body="At launch, allocations run as separately managed accounts inside your own Interactive Brokers account. No pooling, no fund, no tim custody. You can withdraw any day."
              />
              <TrustSignal
                title="Performance fees only, high-watermark"
                body="No management fee on capital, no monthly subscription, nothing charged on losses. Traders earn a share of profits on a high-watermark basis — you never pay twice for the same gain."
              />
              <TrustSignal
                title="Accredited investors, real broker, real rails"
                body="Built for accredited US investors on Interactive Brokers' institutional infrastructure. Accreditation is verified through Parallel Markets. No simulated capital, no prop-firm games."
              />
            </div>
          </div>

          {/* The one external number we cite — a market fact, explicitly not a
              tim metric. Sourced in docs/competitive.md. */}
          <div className="mt-12 border-t border-line pt-8 max-w-3xl">
            <p className="text-ink-muted leading-relaxed text-[15px]">
              <span className="text-ink">Darwinex proved the model in Europe</span> —
              north of{' '}
              <span className="nums text-ink">$432M</span> allocated to individual
              traders through a regulated marketplace. They can&apos;t legally serve
              US capital. There is no US equivalent. That gap is the entire reason
              tim exists.
            </p>
            <p className="mt-3 text-xs text-ink-subtle">
              The $432M figure is Darwinex&apos;s, not ours. We have allocated nothing
              — no real capital moves through tim pre-license.
            </p>
          </div>

          {/* Honest waitlist signal: a real count, shown only once it's
              meaningful. Below the floor we say nothing numeric rather than
              flashing a thin number. */}
          {stats.waitlistCount >= WAITLIST_DISPLAY_FLOOR && (
            <p className="mt-8 text-sm text-ink-subtle">
              <span className="nums text-ink">
                {stats.waitlistCount.toLocaleString()}
              </span>{' '}
              traders and investors have joined the waitlist so far.
            </p>
          )}
        </div>
      </section>

      {/* Featured. Looser section. No eyebrow. */}
      {featured.length > 0 && (
        <section className="border-b border-line">
          <div className="container-wide py-24">
            <div className="flex items-end justify-between gap-4 flex-wrap">
              <div className="max-w-2xl">
                <h2 className="display text-3xl md:text-[2.5rem] leading-[1.1] text-ink">
                  Top of the leaderboard.
                </h2>
                <p className="mt-5 text-ink-muted leading-relaxed">
                  Ranked by risk-adjusted return. The profiles below are seeded demos
                  while real traders onboard. The chain you can verify, the math you can
                  re-derive — both real.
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

      {/* Two columns — different from a card grid, no eyebrow. */}
      <section className="border-b border-line">
        <div className="container-wide py-24 md:py-28">
          <div className="grid gap-14 md:gap-20 md:grid-cols-2">
            <SplitColumn
              tag="Traders"
              title="Get your live IBKR history cryptographically verified."
              body="Show your real edge today. When tim is licensed, the legal, compliance, and capital-matching is done for you — you keep trading."
              fee="At launch: you take 20% of profits. Today: free; the verification engine has no fee."
              cta="Join trader waitlist"
              persona="trader"
            />
            <SplitColumn
              tag="Investors"
              title="Browse verified algorithmic traders today."
              body="Sign non-binding letters of intent for the traders you would back. When tim is licensed: allocate from $10K, your money stays in your own brokerage, every position visible in real time."
              fee="At launch: performance fees on actual gains. Today: no money moves at all."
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
              <h2 className="display text-3xl md:text-[2.5rem] leading-[1.1] text-ink">
                Common questions.
              </h2>
              <p className="mt-5 text-ink-muted text-sm leading-relaxed">
                If yours isn&apos;t answered here, the{' '}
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
                a="Your capital stays in your own brokerage account at Interactive Brokers. tim never has custody. You can withdraw or close positions any time, the same way you would interact with any other brokerage holding."
              />
              <FAQ
                q="How do you verify a trader's track record?"
                a="We read their full live execution history through IBKR's API. Every trade is hashed and chained — modifying any historical trade invalidates every later hash. The chain root is anchored to the Bitcoin blockchain via OpenTimestamps."
              />
              <FAQ
                q="What's the fee structure?"
                a="Performance-fee only. Traders earn a percentage of profits they generate for you (typically 15–25%); tim takes a cut of that. No management fees on capital, no fees on losses. High-watermark basis — you never pay twice for the same gain."
              />
              <FAQ
                q="Do I need to be an accredited investor?"
                a="Yes. SEC rules require it for the size and risk profile this platform targets. Accredited investors are generally those with $1M+ net worth (excluding primary residence) or $200K+ income for two years. We verify status through Parallel Markets."
              />
              <FAQ
                q="Is tim a registered investment adviser?"
                a="Not yet. We're pre-launch and pre-license. We are actively pursuing either direct SEC/state registration or a sub-advisor arrangement under an existing RIA umbrella. Until that's in place, no real capital moves through the platform."
              />
              <FAQ
                q="What if a trader stops performing?"
                a="You can reduce or withdraw your allocation any time. Per-investor stop-loss limits are enforced at the brokerage layer. We can also revoke a trader's platform access instantly if there's any sign of manipulation or breach of agreement."
              />
            </div>
          </div>
        </div>
      </section>

      {/* Closing — no card chrome, just a short paragraph and a form. */}
      <section>
        <div className="container-wide py-24 md:py-28">
          <div className="grid gap-12 md:grid-cols-12 items-end">
            <div className="md:col-span-7">
              <h2 className="display text-3xl md:text-[2.5rem] leading-[1.1] text-ink">
                We&apos;re building this in public.
              </h2>
              <p className="mt-5 text-ink-muted leading-relaxed max-w-xl">
                Pre-revenue, pre-license, pre-launch. What exists today: the verification
                engine, the schema, and the first verified profiles. What&apos;s next:
                real-trader onboarding, RIA partnership, live trading.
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

function TrustSignal({ title, body }: { title: string; body: string }) {
  return (
    <div className="bg-canvas p-6">
      <h3 className="text-[15px] font-medium tracking-tight text-ink">{title}</h3>
      <p className="mt-2 text-sm text-ink-muted leading-relaxed">{body}</p>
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
