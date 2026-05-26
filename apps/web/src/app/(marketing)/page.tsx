import Link from 'next/link';
import {
  ArrowRight,
  ShieldCheck,
  LineChart,
  Lock,
  Coins,
  ChevronRight,
  Sparkles,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { WaitlistForm } from '@/components/waitlist-form';
import { TraderCard } from '@/components/trader-card';
import { loadVerifiedTraderCards, sortTraders } from '@/lib/traders';

export default async function LandingPage() {
  const traders = await loadVerifiedTraderCards();
  const featured = sortTraders(traders, 'sharpe').slice(0, 3);

  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden border-b border-line">
        <div className="absolute inset-0 bg-grid-fade pointer-events-none" />
        <div className="container-wide relative pt-20 pb-24 md:pt-28 md:pb-32">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-line bg-canvas-card/50 px-3 py-1 text-xs text-ink-muted backdrop-blur-sm">
              <Sparkles className="h-3 w-3 text-accent" />
              <span>Pre-launch · Cryptographic verification engine live</span>
            </div>
            <h1 className="mt-6 text-4xl md:text-6xl lg:text-7xl font-semibold leading-[1.02] tracking-tighter text-ink">
              Where{' '}
              <span className="text-accent">profitable algorithmic traders</span>{' '}
              meet accredited US capital.
            </h1>
            <p className="mt-7 text-lg md:text-xl text-ink-muted max-w-2xl leading-relaxed">
              Talented traders stuck on small accounts. Accredited investors locked out of
              everything except hedge funds. tim is the regulated, transparent, sub-advisor
              infrastructure that lets them meet.
            </p>
            <div className="mt-9 flex flex-col sm:flex-row gap-3">
              <Button asChild size="lg">
                <Link href="/marketplace">
                  Browse verified traders <ArrowRight className="ml-1 h-4 w-4" />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link href="/how-it-works">How it works</Link>
              </Button>
            </div>
            <p className="mt-8 text-xs text-ink-subtle">
              Pre-launch. Not currently a registered investment adviser. Not soliciting or
              accepting capital.{' '}
              <Link href="/legal/regulatory" className="underline hover:text-ink-muted">
                Read the regulatory status
              </Link>
              .
            </p>
          </div>

          {/* Waitlist card floats inside the hero on large screens */}
          <div className="mt-16 lg:absolute lg:mt-0 lg:right-8 lg:top-28 lg:w-[360px]">
            <div className="rounded-2xl border border-line bg-canvas-card/80 backdrop-blur-xl p-6 shadow-glow-sm">
              <p className="text-xs uppercase tracking-widest text-accent font-medium">
                Waitlist
              </p>
              <h3 className="mt-2 text-lg font-semibold tracking-tight">
                Be first when verified traders go live
              </h3>
              <div className="mt-5">
                <WaitlistForm defaultPersona="investor" source="hero" />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* What's broken today */}
      <section className="border-b border-line">
        <div className="container-wide py-20 md:py-24">
          <div className="max-w-3xl">
            <Eyebrow>The gap</Eyebrow>
            <h2 className="mt-3 text-3xl md:text-4xl font-semibold tracking-tighter">
              The talent and the capital both exist.{' '}
              <span className="text-ink-muted">The bridge doesn&apos;t.</span>
            </h2>
            <p className="mt-5 text-ink-muted leading-relaxed text-lg max-w-2xl">
              A profitable algo trader has three impossible options. An accredited
              investor who wants algorithmic exposure has two equally bad ones. Both sides
              know it. Nobody has fixed it in the US.
            </p>
          </div>
          <div className="mt-12 grid gap-5 md:grid-cols-2">
            <ProblemCard
              who="For traders"
              items={[
                ['Launch a hedge fund', '$200K–$500K in legal fees'],
                ['Become a licensed RIA', 'Years of compliance, then find clients yourself'],
                ['Use a prop firm', '93% fail rate, simulated capital, payouts denied'],
              ]}
            />
            <ProblemCard
              who="For investors"
              items={[
                ['Hedge fund', '2-and-20 fees, multi-year lockup, opaque'],
                ['Find a trader on Twitter', 'No verified track record, no legal protection'],
              ]}
            />
          </div>
        </div>
      </section>

      {/* Pillars */}
      <section className="border-b border-line bg-canvas-alt/30">
        <div className="container-wide py-20 md:py-24">
          <div className="max-w-3xl">
            <Eyebrow>What makes tim different</Eyebrow>
            <h2 className="mt-3 text-3xl md:text-4xl font-semibold tracking-tighter">
              Four foundations everyone else is missing.
            </h2>
            <p className="mt-5 text-ink-muted leading-relaxed max-w-2xl">
              Other US platforms have one or two of these. None have all four together.
            </p>
          </div>
          <div className="mt-12 grid gap-px bg-line rounded-xl overflow-hidden md:grid-cols-2 lg:grid-cols-4">
            <Pillar
              icon={<ShieldCheck className="h-5 w-5" />}
              title="Cryptographic track records"
              body="Every trade SHA-256 chained and anchored to Bitcoin via OpenTimestamps. Retroactive edits are mathematically detectable. Anyone can re-verify."
            />
            <Pillar
              icon={<Lock className="h-5 w-5" />}
              title="Your money stays your money"
              body="At launch: separately managed accounts in your own IBKR brokerage. No pooling. No fund. You can pull your allocation any day."
            />
            <Pillar
              icon={<LineChart className="h-5 w-5" />}
              title="Real-time mirror execution"
              body="At launch: when the trader buys, your account buys in proportion within milliseconds. Today a simulation runs the same math against historical chains."
            />
            <Pillar
              icon={<Coins className="h-5 w-5" />}
              title="Performance fees only"
              body="At launch: no flat monthly subscriptions. Traders earn when you earn, on a high-watermark basis so you never pay twice for the same gain."
            />
          </div>
        </div>
      </section>

      {/* Split */}
      <section className="border-b border-line">
        <div className="container-wide py-20 md:py-24">
          <div className="grid gap-px bg-line rounded-xl overflow-hidden md:grid-cols-2">
            <SplitCard
              tag="Traders"
              title="Get your live IBKR history cryptographically verified."
              body="Show your real edge to the world without lifting a finger. When we're licensed, we do the legal, compliance, and capital-matching work so you can keep trading."
              fee="At launch: 20% of profits. Today: no fees, the verification engine is free."
              cta="Join trader waitlist"
              persona="trader"
            />
            <SplitCard
              tag="Investors"
              title="Browse verified algorithmic traders today."
              body="Sign non-binding letters of intent for the traders you'd back. When we're licensed: allocate as little as $10K, your money stays in your own brokerage, see every position in real time."
              fee="At launch: performance fees on actual gains. Today: no money moves at all."
              cta="Join investor waitlist"
              persona="investor"
            />
          </div>
        </div>
      </section>

      {/* Featured traders */}
      {featured.length > 0 && (
        <section className="border-b border-line">
          <div className="container-wide py-20 md:py-24">
            <div className="flex items-end justify-between gap-4 flex-wrap">
              <div className="max-w-2xl">
                <Eyebrow>Top verified, right now</Eyebrow>
                <h2 className="mt-3 text-3xl md:text-4xl font-semibold tracking-tighter">
                  Ranked by risk-adjusted return.
                </h2>
                <p className="mt-4 text-ink-muted leading-relaxed">
                  All profiles below are seeded demos while we onboard real applicants — but
                  the chain you can verify is real.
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

      {/* FAQ */}
      <section className="border-b border-line">
        <div className="container-wide py-20 md:py-24">
          <div className="max-w-3xl">
            <Eyebrow>FAQ</Eyebrow>
            <h2 className="mt-3 text-3xl md:text-4xl font-semibold tracking-tighter">
              Questions we get a lot.
            </h2>
          </div>
          <div className="mt-12 grid gap-x-12 gap-y-10 md:grid-cols-2 max-w-5xl">
            <FAQ
              q="Is my money safe?"
              a="Your capital stays in your own brokerage account at Interactive Brokers. tim never has custody. You can withdraw or close positions at any time, the same way you'd interact with any other brokerage holding."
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
      </section>

      {/* Closing CTA */}
      <section>
        <div className="container-wide py-20 md:py-28">
          <div className="rounded-2xl border border-line bg-canvas-card p-10 md:p-14 relative overflow-hidden">
            <div className="absolute inset-0 bg-grid-fade pointer-events-none" />
            <div className="relative max-w-3xl">
              <Eyebrow>Building in public</Eyebrow>
              <h2 className="mt-3 text-3xl md:text-4xl font-semibold tracking-tighter">
                We&apos;re pre-revenue, pre-license, and pre-launch.
              </h2>
              <p className="mt-5 text-ink-muted leading-relaxed">
                What we already have: the cryptographic verification engine, a schema for
                the full marketplace, and the first 5 demonstrably verified trader profiles.
                What we&apos;re working on now: connecting real IBKR sandbox accounts,
                onboarding the first 30 real traders, and securing the path through
                licensing.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Button asChild>
                  <Link href="/marketplace">Open the marketplace</Link>
                </Button>
                <Button asChild variant="outline">
                  <Link href="/leaderboard">See the leaderboard</Link>
                </Button>
                <Button asChild variant="ghost">
                  <Link href="/how-it-works">How verification works →</Link>
                </Button>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

function Eyebrow({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-xs uppercase tracking-[0.2em] text-accent font-medium">{children}</p>
  );
}

function FAQ({ q, a }: { q: string; a: string }) {
  return (
    <div>
      <h3 className="font-semibold text-ink tracking-tight">{q}</h3>
      <p className="mt-3 text-sm text-ink-muted leading-relaxed">{a}</p>
    </div>
  );
}

function ProblemCard({ who, items }: { who: string; items: [string, string][] }) {
  return (
    <div className="rounded-xl border border-line bg-canvas-card p-6">
      <p className="text-xs uppercase tracking-[0.2em] text-ink-subtle font-medium mb-4">
        {who}
      </p>
      <ul className="space-y-3.5">
        {items.map(([option, cost]) => (
          <li
            key={option}
            className="flex flex-col sm:flex-row sm:justify-between gap-1 pb-3 last:pb-0 border-b border-line last:border-0"
          >
            <span className="font-medium text-ink">{option}</span>
            <span className="text-sm text-ink-muted">{cost}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Pillar({
  icon,
  title,
  body,
}: {
  icon: React.ReactNode;
  title: string;
  body: string;
}) {
  return (
    <div className="bg-canvas p-8 transition-colors hover:bg-canvas-card">
      <div className="inline-flex items-center justify-center h-10 w-10 rounded-lg bg-accent/10 border border-accent/20 text-accent mb-5">
        {icon}
      </div>
      <h3 className="font-semibold tracking-tight text-ink">{title}</h3>
      <p className="mt-2.5 text-sm text-ink-muted leading-relaxed">{body}</p>
    </div>
  );
}

function SplitCard({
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
    <div className="bg-canvas p-8 md:p-10">
      <p className="text-xs uppercase tracking-[0.2em] text-accent font-medium">{tag}</p>
      <h3 className="mt-3 text-2xl md:text-3xl font-semibold tracking-tight text-ink leading-tight">
        {title}
      </h3>
      <p className="mt-4 text-ink-muted leading-relaxed">{body}</p>
      <p className="mt-5 text-sm text-ink-subtle border-l-2 border-accent/40 pl-4 py-1">
        {fee}
      </p>
      <div className="mt-8">
        <WaitlistForm defaultPersona={persona} source={`split_${persona}`} ctaLabel={cta} />
      </div>
    </div>
  );
}
