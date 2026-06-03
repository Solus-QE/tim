import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { WaitlistForm } from '@/components/waitlist-form';
import { type TraderCardData } from '@/components/trader-card';
import { fmtPct, fmtPctUnsigned, fmtRatio } from '@/lib/utils';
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
  const featured = sortTraders(traders, 'sharpe').slice(0, 5);
  const hero = featured[0] ?? null;

  return (
    <>
      {/* ── Hero ─────────────────────────────────────────────────────── */}
      <section className="border-b border-line">
        <div className="container-wide grid items-start gap-x-12 gap-y-14 py-16 md:py-24 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="max-w-2xl">
            <p className="kicker">Verified algorithmic trading</p>
            <h1 className="display mt-5 text-[clamp(2.75rem,6vw,5rem)] text-ink">
              Real track records,{' '}
              <span className="italic font-normal">proven on-chain.</span>
            </h1>
            <p className="lede mt-6 max-w-xl text-xl text-ink-muted">
              Sisul connects profitable algorithmic traders with accredited US
              investors. We pull a trader&apos;s full history from their broker, hash
              it into a tamper-evident chain, and anchor it to Bitcoin — so the edge
              is provable before a dollar moves.
            </p>
            <div className="mt-9 flex flex-col items-start gap-x-6 gap-y-4 sm:flex-row sm:items-center">
              <Button asChild size="lg" variant="primary">
                <Link href="/marketplace">Browse verified traders</Link>
              </Button>
              <Link
                href="/how-it-works"
                className="group inline-flex items-center gap-1.5 text-[15px] font-semibold text-ink underline-offset-4 hover:underline"
              >
                See how verification works
                <span aria-hidden className="transition-transform group-hover:translate-x-0.5">
                  →
                </span>
              </Link>
            </div>
            <dl className="mt-12 flex flex-wrap items-end gap-x-10 gap-y-5 border-t border-line pt-7">
              <InlineStat label="Verified traders" value={stats.verifiedTraderCount.toLocaleString()} />
              <InlineStat label="Chain-linked trades" value={stats.chainTradeCount.toLocaleString()} />
              <InlineStat label="Bitcoin anchors" value={stats.anchorCount.toLocaleString()} />
            </dl>
          </div>

          <div className="lg:pl-4">
            <HeroTearSheet trader={hero} />
          </div>
        </div>
      </section>

      {/* ── Built-on strip ───────────────────────────────────────────── */}
      <section className="border-b border-line bg-canvas-alt">
        <div className="container-wide flex flex-wrap items-center gap-x-3 gap-y-2 py-4 text-[13px] text-ink-muted">
          <span className="label">Built on</span>
          {['Alpaca brokerage', 'SHA-256 hash chains', 'Bitcoin / OpenTimestamps', 'SEC Rule 506(c)'].map(
            (t, i) => (
              <span key={t} className="flex items-center gap-3">
                {i > 0 && <span aria-hidden className="text-ink-subtle">·</span>}
                <span className="font-medium">{t}</span>
              </span>
            ),
          )}
        </div>
      </section>

      {/* ── How it works — broadsheet conditions ─────────────────────── */}
      <section className="border-b border-line">
        <div className="container-wide py-20 md:py-28">
          <div className="max-w-3xl">
            <p className="kicker">How it works</p>
            <h2 className="display mt-4 text-[clamp(2rem,4vw,3.25rem)] text-ink">
              Four things have to be true at once.
            </h2>
            <p className="lede mt-5 max-w-2xl text-lg text-ink-muted">
              Every US platform has one or two of these. You need all four for an
              individual algo trader to manage outside money — safely, legally, and
              with a record anyone can check.
            </p>
          </div>
          <div className="mt-12 divide-y divide-line border-t border-line">
            {CONDITIONS.map((c) => (
              <Condition key={c.n} {...c} />
            ))}
          </div>
        </div>
      </section>

      {/* ── The opening — $432M figure ───────────────────────────────── */}
      <section className="border-b border-line bg-canvas-alt">
        <div className="container-wide grid gap-x-12 gap-y-8 py-20 md:grid-cols-[0.9fr_1.1fr] md:items-center md:py-28">
          <div>
            <p className="kicker">The opening</p>
            <p className="display mt-3 text-[clamp(4rem,9vw,7.5rem)] leading-[0.9] text-ink">
              $432M
            </p>
          </div>
          <div className="max-w-xl">
            <p className="lede text-xl text-ink md:text-2xl">
              routed to individual traders in Europe through Darwinex&apos;s regulated
              marketplace. The model works — it just can&apos;t legally take US money,
              and nobody has built the US version.
            </p>
            <p className="mt-5 leading-relaxed text-ink-muted">
              We&apos;re pre-launch, so we won&apos;t show you logos or testimonials we
              don&apos;t have. What we can show you is the engine, and one number from
              the market we&apos;re walking into.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2">
              <Link
                href={
                  stats.sampleVerifiedSlug
                    ? `/verify/${stats.sampleVerifiedSlug}`
                    : '/how-it-works'
                }
                className="group inline-flex items-center gap-1.5 font-semibold text-brand underline-offset-4 hover:underline"
              >
                {stats.sampleVerifiedSlug ? 'Verify a live chain yourself' : 'How verification works'}
                <span aria-hidden className="transition-transform group-hover:translate-x-0.5">→</span>
              </Link>
              {stats.waitlistCount >= WAITLIST_DISPLAY_FLOOR && (
                <span className="text-sm text-ink-subtle">
                  <span className="nums font-semibold text-ink">
                    {stats.waitlistCount.toLocaleString()}
                  </span>{' '}
                  on the waitlist
                </span>
              )}
            </div>
            <p className="mt-6 text-xs leading-relaxed text-ink-subtle">
              The $432M is Darwinex&apos;s number, not ours. Sisul has allocated
              nothing — no real money moves here pre-license.
            </p>
          </div>
        </div>
      </section>

      {/* ── Featured traders — league table ──────────────────────────── */}
      {featured.length > 0 && (
        <section className="border-b border-line">
          <div className="container-wide py-20 md:py-28">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="max-w-2xl">
                <p className="kicker">Top of the book</p>
                <h2 className="display mt-4 text-[clamp(1.9rem,3.5vw,2.75rem)] text-ink">
                  Ranked by risk-adjusted return.
                </h2>
                <p className="lede mt-4 text-lg text-ink-muted">
                  Seeded demos while real traders onboard — but the chain is real, and
                  you can verify it yourself.
                </p>
              </div>
              <Link
                href="/marketplace"
                className="group inline-flex items-center gap-1.5 font-semibold text-brand underline-offset-4 hover:underline"
              >
                Full marketplace
                <span aria-hidden className="transition-transform group-hover:translate-x-0.5">→</span>
              </Link>
            </div>

            <div className="mt-10 border-t border-line">
              <div className="hidden grid-cols-[2.2fr_1fr_1fr_1fr_0.8fr] gap-4 border-b border-line py-3 md:grid">
                <span className="label">Trader</span>
                <span className="label text-right">12-mo</span>
                <span className="label text-right">Sharpe</span>
                <span className="label text-right">Max DD</span>
                <span className="label text-right">Fee</span>
              </div>
              <ul className="divide-y divide-line">
                {featured.map((t) => (
                  <LeagueRow key={t.publicSlug} trader={t} />
                ))}
              </ul>
            </div>
          </div>
        </section>
      )}

      {/* ── Get started — two sides ──────────────────────────────────── */}
      <section className="border-b border-line">
        <div className="container-wide py-20 md:py-28">
          <p className="kicker">Get started</p>
          <h2 className="display mt-4 max-w-3xl text-[clamp(1.9rem,3.5vw,2.75rem)] text-ink">
            Two sides, one rail between them.
          </h2>
          <div className="mt-12 grid gap-y-12 md:grid-cols-2 md:divide-x md:divide-line">
            <SplitColumn
              className="md:pr-12"
              tag="For traders"
              title="Get your real track record verified."
              body="Prove your edge now. Once Sisul is licensed, we handle the legal, compliance, and investor side — you just keep trading."
              fee="At launch you keep 20% of the profits. Today it's free; verification costs nothing."
              cta="Join trader waitlist"
              persona="trader"
            />
            <SplitColumn
              className="md:pl-12"
              tag="For investors"
              title="Back the traders you'd bet on."
              body="Sign non-binding letters of intent today. Once licensed, allocate from $10K, keep the money in your own brokerage, and watch every position in real time."
              fee="At launch you pay performance fees on real gains. Today, no money moves at all."
              cta="Join investor waitlist"
              persona="investor"
            />
          </div>
        </div>
      </section>

      {/* ── FAQ ──────────────────────────────────────────────────────── */}
      <section className="border-b border-line">
        <div className="container-wide grid gap-x-12 gap-y-10 py-20 md:grid-cols-[0.7fr_1.3fr] md:py-28">
          <div>
            <p className="kicker">FAQ</p>
            <h2 className="display mt-4 text-[clamp(1.9rem,3.5vw,2.75rem)] text-ink">
              Common questions.
            </h2>
            <p className="lede mt-5 text-lg text-ink-muted">
              For the licensing position in detail, see the{' '}
              <Link href="/legal/regulatory" className="text-brand underline underline-offset-4">
                regulatory page
              </Link>
              .
            </p>
          </div>
          <div className="border-t border-line">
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
              a="Yes. SEC rules require it for the size and risk profile this platform targets — generally $1M+ net worth (excluding your home) or $200K+ income for two years. We verify status through Parallel Markets."
            />
            <FAQ
              q="Is Sisul a registered investment adviser?"
              a="Not yet. We're pre-launch and pre-license, pursuing either direct SEC/state registration or a sub-advisor arrangement under an existing RIA umbrella. Until that's done, no real money moves through the platform."
            />
            <FAQ
              q="What if a trader stops performing?"
              a="You can reduce or withdraw your allocation whenever you want. Per-investor stop-loss limits are enforced at the brokerage layer, and we can revoke a trader's access immediately on any sign of manipulation or breach."
            />
          </div>
        </div>
      </section>

      {/* ── Closing — inverted band ──────────────────────────────────── */}
      <section className="dark border-t border-line bg-canvas text-ink">
        <div className="container-wide grid items-end gap-12 py-20 md:grid-cols-12 md:py-28">
          <div className="md:col-span-7">
            <p className="kicker">Status</p>
            <h2 className="display mt-4 text-[clamp(2rem,4vw,3.25rem)] text-ink">
              We&apos;re building this in the open.
            </h2>
            <p className="lede mt-5 max-w-xl text-lg text-ink-muted">
              Pre-revenue, pre-license. What works today: the verification engine and
              the first verified profiles. What&apos;s next: real traders, an RIA
              partnership, and live trading.
            </p>
          </div>
          <div className="md:col-span-5">
            <WaitlistForm defaultPersona="investor" source="footer" />
          </div>
        </div>
      </section>
    </>
  );
}

/* ── content ───────────────────────────────────────────────────────── */

const CONDITIONS = [
  {
    n: '01',
    title: 'We verify the track record',
    body: "A trader's full history is read straight from their broker and hashed into a chain whose root is stamped onto Bitcoin. Edit any past trade and the chain breaks, visibly. Every profile re-derives the whole thing on demand.",
  },
  {
    n: '02',
    title: 'Your money stays in your account',
    body: 'Allocations live in your own brokerage account — no pooled fund, no lock-up. Sisul only ever gets permission to place trades, never custody. Pre-license, nothing is allocated yet.',
  },
  {
    n: '03',
    title: 'Your account follows the trader',
    body: 'When the trader trades, your account mirrors it, scaled to your size, within milliseconds. The same code runs it as a simulation today, so nothing changes on launch day.',
  },
  {
    n: '04',
    title: 'You pay on profits, or not at all',
    body: 'No subscription, no management fee. A trader earns a cut of the profit they make you, on a high-watermark basis, so a drawdown and recovery never costs you twice. Lose money, pay nothing.',
  },
];

/* ── pieces ────────────────────────────────────────────────────────── */

function InlineStat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dd className="nums text-2xl font-semibold leading-none text-ink">{value}</dd>
      <dt className="label mt-2">{label}</dt>
    </div>
  );
}

/** Editorial fund tear-sheet — the featured trader as a financial fact box.
 *  Hairline borders, real data, no chrome or tilt. */
function HeroTearSheet({ trader }: { trader: TraderCardData | null }) {
  if (!trader) {
    return (
      <div className="border border-line bg-canvas-card p-6">
        <p className="text-sm text-ink-muted">Verified profiles load here as traders onboard.</p>
      </div>
    );
  }
  const ret = trader.metrics.totalReturn ?? 0;
  return (
    <div className="border border-line bg-canvas-card">
      <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
        <p className="display text-base text-ink">{trader.displayName}</p>
        <span className="label flex items-center gap-1.5 text-success">
          <span className="dot bg-term-green" /> Verified
        </span>
      </div>
      <div className="px-5 py-5">
        <p className="label">Twelve-month return</p>
        <p className={'nums mt-1.5 text-4xl font-semibold leading-none ' + (ret >= 0 ? 'text-success' : 'text-danger')}>
          {fmtPct(trader.metrics.totalReturn)}
        </p>
        <dl className="mt-5 border-y border-line">
          <TearRow label="Sharpe ratio" value={fmtRatio(trader.metrics.sharpe)} />
          <TearRow label="Maximum drawdown" value={fmtPctUnsigned(trader.metrics.maxDrawdown, 1)} />
          <TearRow label="Recorded trades" value={trader.metrics.tradeCount.toLocaleString()} />
        </dl>
        <p className="mt-4 text-[11px] leading-relaxed text-ink-subtle">
          Root hash anchored to Bitcoin via OpenTimestamps — tamper-evident and
          independently verifiable at <span className="nums">/verify</span>.
        </p>
      </div>
    </div>
  );
}

function TearRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-line py-2.5 last:border-b-0">
      <dt className="text-sm text-ink-muted">{label}</dt>
      <dd className="nums text-sm font-semibold text-ink">{value}</dd>
    </div>
  );
}

function Condition({ n, title, body }: { n: string; title: string; body: string }) {
  return (
    <div className="grid gap-x-10 gap-y-3 py-8 md:grid-cols-12">
      <div className="flex items-baseline gap-4 md:col-span-5">
        <span className="display text-3xl text-brand">{n}</span>
        <h3 className="display text-xl leading-snug text-ink">{title}</h3>
      </div>
      <p className="max-w-2xl leading-relaxed text-ink-muted md:col-span-7">{body}</p>
    </div>
  );
}

function LeagueRow({ trader }: { trader: TraderCardData }) {
  const ret = trader.metrics.totalReturn ?? 0;
  return (
    <li>
      <Link
        href={`/t/${trader.publicSlug}`}
        className="group grid grid-cols-2 items-baseline gap-x-4 gap-y-1 py-4 md:grid-cols-[2.2fr_1fr_1fr_1fr_0.8fr]"
      >
        <div className="md:col-span-1">
          <span className="display text-lg text-ink underline-offset-4 group-hover:underline">
            {trader.displayName}
          </span>
          {trader.isDemoSeed && <span className="label ml-2 align-middle text-warn">Demo</span>}
          <span className="mt-0.5 block text-xs text-ink-subtle md:hidden">
            Sharpe {fmtRatio(trader.metrics.sharpe)} · {trader.metrics.tradeCount.toLocaleString()} trades
          </span>
        </div>
        <span className={'nums text-right text-base ' + (ret >= 0 ? 'text-success' : 'text-danger')}>
          {fmtPct(trader.metrics.totalReturn)}
        </span>
        <span className="nums hidden text-right text-ink-muted md:block">
          {fmtRatio(trader.metrics.sharpe)}
        </span>
        <span className="nums hidden text-right text-danger/90 md:block">
          {fmtPctUnsigned(trader.metrics.maxDrawdown, 1)}
        </span>
        <span className="nums hidden text-right text-ink-muted md:block">
          {(trader.performanceFeeShare * 100).toFixed(0)}%
        </span>
      </Link>
    </li>
  );
}

function SplitColumn({
  className,
  tag,
  title,
  body,
  fee,
  cta,
  persona,
}: {
  className?: string;
  tag: string;
  title: string;
  body: string;
  fee: string;
  cta: string;
  persona: 'trader' | 'investor';
}) {
  return (
    <div className={className}>
      <p className="label">{tag}</p>
      <h3 className="display mt-3 text-2xl text-ink">{title}</h3>
      <p className="mt-4 leading-relaxed text-ink-muted">{body}</p>
      <p className="mt-4 text-sm text-ink-subtle">{fee}</p>
      <div className="mt-7">
        <WaitlistForm defaultPersona={persona} source={`split_${persona}`} ctaLabel={cta} />
      </div>
    </div>
  );
}

function FAQ({ q, a }: { q: string; a: string }) {
  return (
    <details className="group border-b border-line py-5">
      <summary className="flex cursor-pointer list-none items-baseline justify-between gap-4 marker:hidden [&::-webkit-details-marker]:hidden">
        <span className="display text-lg text-ink">{q}</span>
        <span
          aria-hidden
          className="shrink-0 text-xl leading-none text-ink-subtle transition-transform duration-200 group-open:rotate-45"
        >
          +
        </span>
      </summary>
      <p className="mt-3 max-w-2xl leading-relaxed text-ink-muted">{a}</p>
    </details>
  );
}
