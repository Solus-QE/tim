import Link from 'next/link';
import { ArrowRight, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { WaitlistForm } from '@/components/waitlist-form';
import { TraderCard } from '@/components/trader-card';
import { loadVerifiedTraderCards, loadPlatformStats, sortTraders } from '@/lib/traders';

export default async function LandingPage() {
  const [traders, stats] = await Promise.all([
    loadVerifiedTraderCards(),
    loadPlatformStats(),
  ]);
  const featured = sortTraders(traders, 'sharpe').slice(0, 3);

  return (
    <>
      {/* Hero — editorial, restrained, real numbers. */}
      <section className="border-b border-line">
        <div className="container-wide pt-16 pb-14 md:pt-24 md:pb-20">
          <h1 className="display text-[2.5rem] sm:text-[3.25rem] md:text-[4rem] lg:text-[4.75rem] leading-[1.02] text-ink max-w-4xl">
            A capital marketplace for the algorithmic traders the hedge funds
            won&apos;t take.
          </h1>
          <p className="mt-7 text-ink-muted max-w-2xl leading-relaxed text-base md:text-lg">
            Verified track records, separately managed accounts, performance fees only.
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

          {/* Live platform stats — no manufactured social proof, just what's
              actually in the database. */}
          <div className="mt-14 md:mt-16 grid grid-cols-3 gap-px bg-line border border-line max-w-2xl">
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

          <p className="mt-8 text-xs text-ink-subtle max-w-2xl">
            Pre-launch. tim is not currently a registered investment adviser, not soliciting
            or accepting capital.{' '}
            <Link href="/legal/regulatory" className="underline hover:text-ink-muted">
              Read the regulatory status
            </Link>
            .
          </p>
        </div>
      </section>

      {/* The gap — kept structurally simple, no decorative cards. */}
      <section className="border-b border-line">
        <div className="container-wide py-20 md:py-24">
          <div className="grid gap-12 md:grid-cols-12">
            <div className="md:col-span-5">
              <span className="label">The gap</span>
              <h2 className="display mt-3 text-3xl md:text-4xl leading-[1.1] text-ink">
                The talent and the capital both exist.{' '}
                <span className="text-ink-muted">The bridge doesn&apos;t.</span>
              </h2>
              <p className="mt-5 text-ink-muted leading-relaxed">
                A profitable algo trader has three impossible options. An accredited
                investor who wants algorithmic exposure has two equally bad ones. Both
                sides know it. Nobody has fixed it in the US.
              </p>
            </div>
            <div className="md:col-span-7 grid gap-10 md:grid-cols-2">
              <ProblemList
                who="For traders"
                items={[
                  ['Launch a hedge fund', '$200K–$500K in legal fees'],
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

      {/* What's actually different — flat editorial list, no icon-square grid. */}
      <section className="border-b border-line">
        <div className="container-wide py-20 md:py-24">
          <div className="grid gap-12 md:grid-cols-12">
            <div className="md:col-span-5">
              <span className="label">What&apos;s different</span>
              <h2 className="display mt-3 text-3xl md:text-4xl leading-[1.1] text-ink">
                Four foundations everyone else is missing.
              </h2>
              <p className="mt-5 text-ink-muted leading-relaxed">
                Other US platforms have one or two. None have all four together. The
                combination — verification + custody + execution + fee model — is the
                product.
              </p>
            </div>
            <div className="md:col-span-7">
              <Foundation
                n="01"
                title="Cryptographic track records"
                body="Every trade SHA-256 chained, every batch root anchored to Bitcoin via OpenTimestamps. Retroactive edits are mathematically detectable. Anyone can independently re-derive the chain and confirm — that's what /verify/[trader] exists for."
              />
              <Foundation
                n="02"
                title="Your money stays your money"
                body="At launch: separately managed accounts in your own IBKR brokerage. No pooling. No fund. You can pull your allocation any day. The platform receives execution authority only — never custody."
              />
              <Foundation
                n="03"
                title="Real-time mirror execution"
                body="At launch: when the trader buys, your account buys in proportion within milliseconds. Today a simulation runs the same math against the verified history. The two paths share the same engine."
              />
              <Foundation
                n="04"
                title="Performance fees only"
                body="At launch: no flat monthly subscriptions, no management fees on capital. Traders earn a percentage of profits on a high-watermark basis. You never pay twice for the same gain."
                last
              />
            </div>
          </div>
        </div>
      </section>

      {/* Featured traders — kept since this is real product data, not marketing fluff. */}
      {featured.length > 0 && (
        <section className="border-b border-line">
          <div className="container-wide py-20 md:py-24">
            <div className="flex items-end justify-between gap-4 flex-wrap">
              <div className="max-w-2xl">
                <span className="label">Top of the leaderboard</span>
                <h2 className="display mt-3 text-3xl md:text-4xl leading-[1.1] text-ink">
                  Ranked by risk-adjusted return.
                </h2>
                <p className="mt-5 text-ink-muted leading-relaxed">
                  Profiles below are seeded demos while real traders onboard. The chain you
                  can verify, the math you can re-derive — both real.
                </p>
              </div>
              <Link
                href="/marketplace"
                className="text-accent hover:underline inline-flex items-center gap-1 text-sm"
              >
                Full marketplace <ChevronRight className="h-4 w-4" />
              </Link>
            </div>
            <div className="mt-10 grid gap-5 md:grid-cols-3">
              {featured.map((t) => (
                <TraderCard key={t.publicSlug} trader={t} />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Two-column waitlist split — inline, no floating card. */}
      <section className="border-b border-line">
        <div className="container-wide py-20 md:py-24">
          <div className="grid gap-12 md:grid-cols-2">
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
              body="Sign non-binding letters of intent for the traders you'd back. When tim is licensed: allocate from $10K, your money stays in your own brokerage, every position visible in real time."
              fee="At launch: performance fees on actual gains. Today: no money moves at all."
              cta="Join investor waitlist"
              persona="investor"
            />
          </div>
        </div>
      </section>

      {/* FAQ — straight, no decoration. */}
      <section className="border-b border-line">
        <div className="container-wide py-20 md:py-24">
          <div className="grid gap-12 md:grid-cols-12">
            <div className="md:col-span-4">
              <span className="label">FAQ</span>
              <h2 className="display mt-3 text-3xl md:text-4xl leading-[1.1] text-ink">
                Common questions.
              </h2>
              <p className="mt-5 text-ink-muted text-sm leading-relaxed">
                If yours isn&apos;t answered here, the{' '}
                <Link href="/legal/regulatory" className="text-accent hover:underline">
                  regulatory page
                </Link>{' '}
                covers the licensing position in detail.
              </p>
            </div>
            <div className="md:col-span-8 divide-y divide-line">
              <FAQ
                q="Is my money safe?"
                a="Your capital stays in your own brokerage account at Interactive Brokers. tim never has custody. You can withdraw or close positions any time, the same way you'd interact with any other brokerage holding."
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

      {/* Closing — a single concrete waitlist CTA, no decoration. */}
      <section>
        <div className="container-wide py-20 md:py-24">
          <div className="grid gap-10 md:grid-cols-12 items-end">
            <div className="md:col-span-7">
              <span className="label">Stay close</span>
              <h2 className="display mt-3 text-3xl md:text-4xl leading-[1.1] text-ink">
                We&apos;re building this in public.
              </h2>
              <p className="mt-5 text-ink-muted leading-relaxed max-w-xl">
                Pre-revenue, pre-license, pre-launch. What we have today: the verification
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
    <div className="bg-canvas px-5 py-4">
      <p className="text-[10px] uppercase tracking-[0.18em] text-ink-subtle font-medium">
        {label}
      </p>
      <p className="mt-2 nums text-2xl md:text-[2rem] font-medium text-ink leading-none tracking-tight">
        {value}
      </p>
    </div>
  );
}

function ProblemList({ who, items }: { who: string; items: [string, string][] }) {
  return (
    <div>
      <p className="label mb-4">{who}</p>
      <ul className="divide-y divide-line border-y border-line">
        {items.map(([option, cost]) => (
          <li key={option} className="py-3.5 flex justify-between items-baseline gap-4">
            <span className="text-ink font-medium">{option}</span>
            <span className="text-sm text-ink-muted text-right">{cost}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Foundation({
  n,
  title,
  body,
  last,
}: {
  n: string;
  title: string;
  body: string;
  last?: boolean;
}) {
  return (
    <div
      className={
        'grid grid-cols-[auto,1fr] gap-x-6 py-6 ' +
        (last ? '' : 'border-b border-line')
      }
    >
      <span className="nums text-ink-subtle text-sm tracking-wider pt-1">{n}</span>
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
      <span className="label">{tag}</span>
      <h3 className="display mt-3 text-2xl md:text-[1.75rem] leading-[1.15] text-ink">
        {title}
      </h3>
      <p className="mt-4 text-ink-muted leading-relaxed">{body}</p>
      <p className="mt-4 text-sm text-ink-subtle border-l border-line pl-4 py-0.5">{fee}</p>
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
