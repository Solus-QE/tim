import Link from 'next/link';
import { ArrowRight, ShieldCheck, LineChart, Lock, Coins, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { WaitlistForm } from '@/components/waitlist-form';
import { TraderCard } from '@/components/trader-card';
import { loadVerifiedTraderCards, sortTraders } from '@/lib/traders';

export default async function LandingPage() {
  const traders = await loadVerifiedTraderCards();
  const featured = sortTraders(traders, 'sharpe').slice(0, 3);

  return (
    <>
      {/* Hero */}
      <section className="border-b border-ink/10">
        <div className="container-wide py-16 md:py-24">
          <div className="grid gap-10 md:grid-cols-5 items-center">
            <div className="md:col-span-3">
              <p className="text-xs uppercase tracking-widest text-accent font-semibold mb-4">
                Algorithmic trading · Capital marketplace · Accredited US investors
              </p>
              <h1 className="text-4xl md:text-5xl lg:text-6xl font-semibold leading-[1.05] tracking-tight">
                A US marketplace connecting{' '}
                <span className="text-accent">profitable algorithmic traders</span> with
                accredited investors.
              </h1>
              <p className="mt-6 text-lg text-ink-muted max-w-2xl leading-relaxed">
                Talented traders stuck on small accounts. Accredited investors locked out of
                everything except hedge funds. tim is the regulated, transparent, sub-advisor
                infrastructure that lets them meet.
              </p>
              <div className="mt-8 flex flex-col sm:flex-row gap-3">
                <Button asChild size="lg">
                  <Link href="/marketplace">
                    Browse verified traders <ArrowRight className="ml-1 h-4 w-4" />
                  </Link>
                </Button>
                <Button asChild size="lg" variant="outline">
                  <Link href="/how-it-works">How it works</Link>
                </Button>
              </div>
              <p className="mt-6 text-xs text-ink-subtle">
                Pre-launch. Not currently a registered investment adviser. Not soliciting or
                accepting capital. <Link href="/legal/regulatory" className="underline">Read the regulatory status</Link>.
              </p>
            </div>
            <div className="md:col-span-2">
              <Card>
                <CardHeader>
                  <CardTitle>Join the waitlist</CardTitle>
                  <p className="text-sm text-ink-muted">
                    Be first when verified traders go live.
                  </p>
                </CardHeader>
                <CardContent>
                  <WaitlistForm defaultPersona="investor" source="hero" />
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </section>

      {/* What's broken today */}
      <section className="bg-canvas-alt border-b border-ink/10">
        <div className="container-wide py-16">
          <div className="max-w-3xl">
            <h2 className="text-2xl md:text-3xl font-semibold tracking-tight">
              The talent and the capital both exist. The bridge doesn&apos;t.
            </h2>
            <p className="mt-4 text-ink-muted leading-relaxed">
              A profitable algo trader has three impossible options. An accredited investor
              who wants algorithmic exposure has two equally bad ones. Both sides know it.
              Nobody has fixed it in the US.
            </p>
          </div>
          <div className="mt-10 grid gap-6 md:grid-cols-2">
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

      {/* How it differs */}
      <section className="border-b border-ink/10">
        <div className="container-wide py-16">
          <div className="max-w-3xl">
            <h2 className="text-2xl md:text-3xl font-semibold tracking-tight">
              Four foundations everyone else is missing.
            </h2>
            <p className="mt-4 text-ink-muted leading-relaxed">
              Other US platforms have one or two of these. None have all four together.
            </p>
          </div>
          <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            <Pillar
              icon={<ShieldCheck className="h-5 w-5" />}
              title="Cryptographic track records"
              body="Every trade SHA-256-chained and anchored to Bitcoin via OpenTimestamps. Retroactive edits are mathematically detectable. Anyone can re-verify."
            />
            <Pillar
              icon={<Lock className="h-5 w-5" />}
              title="Your money stays your money"
              body="Separately managed accounts in your own IBKR brokerage. No pooling. No fund. You can pull your allocation any day."
            />
            <Pillar
              icon={<LineChart className="h-5 w-5" />}
              title="Real-time mirror execution"
              body="When the trader buys, your account buys in proportion within milliseconds. Watch every fill in your own statements."
            />
            <Pillar
              icon={<Coins className="h-5 w-5" />}
              title="Performance fees only"
              body="No flat monthly subscriptions. Traders earn when you earn, calculated on a high-watermark basis so you never pay twice for the same gain."
            />
          </div>
        </div>
      </section>

      {/* For traders / for investors split */}
      <section className="bg-canvas-alt border-b border-ink/10">
        <div className="container-wide py-16">
          <div className="grid gap-10 md:grid-cols-2">
            <SplitCard
              title="If you're a trader"
              body="Get your live IBKR history cryptographically verified. Show it to the world without lifting a finger. We do the legal, compliance, and capital-matching work so you can keep trading."
              fee="You take 20% of profits. We take a cut of that."
              cta="Join trader waitlist"
              persona="trader"
            />
            <SplitCard
              title="If you're an investor"
              body="Browse verified algorithmic traders. Allocate as little as $10K. Your money stays in your own brokerage. Pull out any time. See every position in real time."
              fee="No management fees pre-license. Performance fees on actual gains."
              cta="Join investor waitlist"
              persona="investor"
            />
          </div>
        </div>
      </section>

      {/* Featured traders teaser */}
      {featured.length > 0 && (
        <section className="border-b border-ink/10">
          <div className="container-wide py-16">
            <div className="flex items-end justify-between gap-4 mb-8 flex-wrap">
              <div className="max-w-2xl">
                <h2 className="text-2xl md:text-3xl font-semibold tracking-tight">
                  Top verified traders, right now.
                </h2>
                <p className="mt-3 text-ink-muted leading-relaxed">
                  Ranked by risk-adjusted return (Sharpe). All profiles below are seeded demos
                  while we onboard real applicants — but the chain you can verify is real.
                </p>
              </div>
              <Link
                href="/marketplace"
                className="text-accent hover:underline inline-flex items-center text-sm"
              >
                Full marketplace <ChevronRight className="h-4 w-4" />
              </Link>
            </div>
            <div className="grid gap-5 md:grid-cols-3">
              {featured.map((t) => (
                <TraderCard key={t.publicSlug} trader={t} />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* FAQ */}
      <section className="border-b border-ink/10">
        <div className="container-wide py-16">
          <div className="max-w-3xl">
            <h2 className="text-2xl md:text-3xl font-semibold tracking-tight">
              Questions we get a lot.
            </h2>
          </div>
          <div className="mt-8 grid gap-6 md:grid-cols-2 max-w-5xl">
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

      {/* What we're building */}
      <section>
        <div className="container-wide py-16">
          <div className="max-w-3xl">
            <h2 className="text-2xl md:text-3xl font-semibold tracking-tight">
              We&apos;re building this in public.
            </h2>
            <p className="mt-4 text-ink-muted leading-relaxed">
              We are pre-revenue, pre-license, and pre-launch. What we already have: the
              cryptographic verification engine, a schema for the full marketplace, and the
              first 5 demonstrably verified trader profiles. What we&apos;re working on now:
              connecting real IBKR sandbox accounts, onboarding the first 30 real traders, and
              securing the path through licensing.
            </p>
            <p className="mt-4 text-ink-muted leading-relaxed">
              See{' '}
              <Link href="/marketplace" className="text-accent hover:underline">
                the marketplace
              </Link>
              ,{' '}
              <Link href="/leaderboard" className="text-accent hover:underline">
                the leaderboard
              </Link>
              , and{' '}
              <Link href="/how-it-works" className="text-accent hover:underline">
                how the cryptographic verification works
              </Link>
              .
            </p>
          </div>
        </div>
      </section>
    </>
  );
}

function FAQ({ q, a }: { q: string; a: string }) {
  return (
    <div>
      <h3 className="font-semibold text-ink">{q}</h3>
      <p className="mt-2 text-sm text-ink-muted leading-relaxed">{a}</p>
    </div>
  );
}

function ProblemCard({ who, items }: { who: string; items: [string, string][] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{who}</CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="space-y-3">
          {items.map(([option, cost]) => (
            <li key={option} className="flex flex-col sm:flex-row sm:justify-between gap-1 border-b border-ink/5 pb-2 last:border-0">
              <span className="font-medium">{option}</span>
              <span className="text-sm text-ink-muted">{cost}</span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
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
    <div>
      <div className="inline-flex items-center justify-center h-9 w-9 rounded bg-accent/10 text-accent mb-3">
        {icon}
      </div>
      <h3 className="font-semibold tracking-tight">{title}</h3>
      <p className="mt-2 text-sm text-ink-muted leading-relaxed">{body}</p>
    </div>
  );
}

function SplitCard({
  title,
  body,
  fee,
  cta,
  persona,
}: {
  title: string;
  body: string;
  fee: string;
  cta: string;
  persona: 'trader' | 'investor';
}) {
  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <p className="text-ink-muted leading-relaxed">{body}</p>
        <p className="mt-4 text-sm text-ink-muted border-l-2 border-accent/40 pl-3">{fee}</p>
        <div className="mt-6">
          <WaitlistForm defaultPersona={persona} source={`split_${persona}`} ctaLabel={cta} />
        </div>
      </CardContent>
    </Card>
  );
}
