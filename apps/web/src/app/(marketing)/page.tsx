import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { WaitlistForm } from '@/components/waitlist-form';
import {
  ProductWindow,
  MiniChain,
  MiniMirror,
  MiniFeeBar,
  MiniEquityChart,
} from '@/components/landing/mockups';
import { loadPlatformStats } from '@/lib/traders';

export default async function LandingPage() {
  const stats = await loadPlatformStats();

  return (
    <>
      {/* ════════════════ DARK TOP ════════════════ */}

      {/* Hero */}
      <section className="hero-aura relative overflow-hidden bg-canvas">
        <div className="dot-grid">
          <div className="container-wide relative pb-10 pt-20 md:pt-28">
            <div className="mx-auto max-w-4xl text-center">
              <h1 className="display text-[clamp(2.4rem,4.4vw,3.5rem)] leading-[1.05] text-ink-muted">
                Stop trusting screenshots.
                <br />
                <span className="text-ink">Start verifying performance.</span>
              </h1>
              <p className="mx-auto mt-6 max-w-xl text-[15px] leading-relaxed text-ink-muted md:text-base">
                Sisul reads a trader&apos;s full broker history, hashes every trade
                into a chain, and anchors it to Bitcoin. Verified traders,
                accredited investors, and a track record anyone can check.
              </p>
              <div className="mt-8 flex items-center justify-center gap-6">
                <Button asChild size="lg" variant="primary">
                  <Link href="/marketplace">Get started</Link>
                </Button>
                <Link
                  href="/how-it-works"
                  className="group inline-flex items-center gap-1.5 text-sm font-semibold text-ink-muted transition-colors hover:text-ink"
                >
                  How it works
                  <span aria-hidden className="transition-transform group-hover:translate-x-0.5">→</span>
                </Link>
              </div>
            </div>

            {/* Marquee: a real screenshot of the verified-trader profile */}
            <BrowserShot
              src="/shots/profile.png"
              alt="A verified trader profile on Sisul, showing re-derived metrics and an intact hash chain"
              url="sisul.app/t/vega-edge"
              className="mx-auto mt-14 max-w-4xl"
            />
          </div>
        </div>
      </section>

      {/* Logo / integrations strip */}
      <section className="bg-canvas">
        <div className="container-wide py-16">
          <p className="text-center text-[11px] font-semibold uppercase tracking-[0.22em] text-ink-subtle">
            Built on
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-x-12 gap-y-5">
            {['Alpaca', 'Bitcoin', 'OpenTimestamps', 'Parallel Markets', 'SEC 506(c)'].map((m) => (
              <span key={m} className="text-base font-semibold tracking-tight text-ink-muted">
                {m}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* Quote strip (placeholder, illustrative) */}
      <section className="border-y border-line bg-canvas-alt">
        <div className="container-wide grid gap-x-10 gap-y-8 py-14 md:grid-cols-4">
          {QUOTES.map((q) => (
            <figure key={q.who}>
              <blockquote className="text-[13.5px] leading-relaxed text-ink-muted">{q.text}</blockquote>
              <figcaption className="mt-3 text-[12px] text-ink-subtle">{q.who}</figcaption>
            </figure>
          ))}
        </div>
      </section>

      {/* Workflow cards */}
      <section className="bg-canvas">
        <div className="container-wide py-20 md:py-28">
          <h2 className="display max-w-2xl text-[clamp(1.6rem,3vw,2.4rem)] leading-tight text-ink">
            The workflow, automated end to end.
          </h2>
          <div className="mt-12 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
            {WORKFLOWS.map((w) => (
              <WorkflowCard key={w.title} {...w} />
            ))}
          </div>
        </div>
      </section>

      {/* Big stats + comparison sub-table */}
      <section className="border-t border-line bg-canvas">
        <div className="container-wide py-20 md:py-28">
          <div className="grid divide-y divide-line overflow-hidden rounded-xl border border-line md:grid-cols-4 md:divide-x md:divide-y-0">
            <BigStat value={stats.chainTradeCount.toLocaleString()} label="Chain-linked trades" />
            <BigStat value={stats.verifiedTraderCount.toLocaleString()} label="Verified traders" />
            <BigStat value={stats.anchorCount.toLocaleString()} label="Bitcoin anchors" />
            <BigStat value="100%" label="On-chain & verifiable" />
          </div>
          <div className="mt-12 grid gap-x-8 gap-y-10 md:grid-cols-3">
            <CompareCol dimension="Track-record check" before="Self-reported" after="Cryptographic proof" />
            <CompareCol dimension="Custody" before="Pooled fund" after="Your own account" />
            <CompareCol dimension="Fees" before="Management fees" after="Performance only" />
          </div>
        </div>
      </section>

      {/* ════════════════ LIGHT MIDDLE ════════════════ */}
      <div className="light bg-canvas text-ink">
        {/* How the work gets done — 2x2 */}
        <section className="bg-canvas">
          <div className="container-wide py-20 md:py-28">
            <p className="label">Built for verifiable capital</p>
            <h2 className="display mt-3 max-w-2xl text-[clamp(1.6rem,3vw,2.4rem)] leading-tight text-ink">
              How the work gets done.
            </h2>
            <div className="mt-12 grid gap-6 md:grid-cols-2">
              <ShotCard
                src="/shots/marketplace.png"
                alt="The Sisul marketplace listing verified algorithmic traders"
                title="Browse verified traders"
                body="Every track record on the marketplace is re-derived from the chain. Filter by return, Sharpe, and drawdown."
              />
              <ShotCard
                src="/shots/leaderboard.png"
                alt="The Sisul leaderboard ranking traders by risk-adjusted return"
                title="Ranked by risk-adjusted return"
                body="A public league table you can sort by return, Sharpe, or discipline. No login required to look."
              />
              <ShotCard
                src="/shots/stress.png"
                alt="The Sisul stress lab replaying a strategy through market regimes"
                title="Stress-test across market regimes"
                body="Replay any strategy through curated historical and synthetic regimes before committing a dollar."
              />
              <ShotCard
                src="/shots/verify.png"
                alt="The Sisul chain verification page showing an intact hash chain"
                title="Verify every chain independently"
                body="Re-run any chain and check the Bitcoin anchor yourself. Download the proof. Trust nothing, verify everything."
              />
            </div>
          </div>
        </section>

        {/* Testimonials (placeholder quotes, honest stats) */}
        <section className="border-t border-line bg-canvas-alt">
          <div className="container-wide grid gap-6 py-20 md:grid-cols-2 md:py-24">
            <StatQuoteCard
              kpiLabel="Funds in Sisul custody"
              kpiValue="$0"
              quote="Capital never leaves the brokerage account. That is the part allocators actually care about."
              who="Illustrative · allocator, family office"
            />
            <StatQuoteCard
              kpiLabel="Trades hash-verified"
              kpiValue="100%"
              quote="Re-deriving every number straight from the chain changes the diligence conversation."
              who="Illustrative · quantitative trader"
            />
          </div>
        </section>

        {/* Comparison table */}
        <section className="border-t border-line bg-canvas">
          <div className="container-wide py-20 md:py-28">
            <h2 className="display max-w-2xl text-[clamp(1.6rem,3vw,2.4rem)] leading-tight text-ink">
              The old way, and the Sisul way.
            </h2>
            <div className="mt-10 overflow-hidden rounded-2xl border border-line bg-canvas-card shadow-soft">
              <div className="hidden grid-cols-[1.6fr_1fr_1fr_1fr] gap-4 border-b border-line px-6 py-3.5 md:grid">
                <span className="label">Capability</span>
                <span className="label">Before</span>
                <span className="label">With Sisul</span>
                <span className="label text-right">Result</span>
              </div>
              <ul className="divide-y divide-line">
                {COMPARISON.map((r) => (
                  <CompareRow key={r.capability} {...r} />
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* Capability stat cards */}
        <section className="border-t border-line bg-canvas-alt">
          <div className="container-wide grid gap-x-10 gap-y-12 py-20 md:grid-cols-3 md:py-24">
            {CAPABILITIES.map((c) => (
              <div key={c.value}>
                <p className="nums text-[clamp(2.5rem,5vw,3.5rem)] font-semibold leading-none text-ink">{c.value}</p>
                <h3 className="display mt-4 text-lg leading-snug text-ink">{c.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-muted">{c.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Enterprise-grade security */}
        <section className="border-t border-line bg-canvas">
          <div className="container-wide py-20 md:py-28">
            <div className="grid gap-x-12 gap-y-8 md:grid-cols-[1.3fr_1fr] md:items-end">
              <div>
                <h2 className="display text-[clamp(1.6rem,3vw,2.4rem)] leading-tight text-ink">
                  Enterprise-grade security.
                </h2>
                <p className="lede mt-4 max-w-xl text-base text-ink-muted">
                  Your capital stays yours. Funds never touch Sisul, the chain is
                  read only, and everything is independently verifiable.
                </p>
                <Link
                  href="/legal/security"
                  className="group mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-brand underline-offset-4 hover:underline"
                >
                  Security &amp; data policy
                  <span aria-hidden className="transition-transform group-hover:translate-x-0.5">→</span>
                </Link>
              </div>
              <div className="flex flex-wrap gap-2 md:justify-end">
                {['No custody', 'Bitcoin-anchored', 'Read-only', 'Rate-limited', '506(c)'].map((b) => (
                  <span key={b} className="rounded-full border border-line bg-canvas-card px-3 py-1 text-xs font-semibold text-ink-muted">
                    {b}
                  </span>
                ))}
              </div>
            </div>
            <div className="mt-12 grid gap-x-8 gap-y-5 border-t border-line pt-8 sm:grid-cols-2 lg:grid-cols-3">
              {SECURITY.map((s) => (
                <TickItem key={s}>{s}</TickItem>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* ════════════════ DARK CTA ════════════════ */}
      <section className="hero-aura bg-canvas">
        <div className="container-wide grid items-end gap-12 py-24 md:grid-cols-12 md:py-32">
          <div className="md:col-span-7">
            <p className="label">Verifiable capital, at scale</p>
            <h2 className="display mt-4 text-[clamp(2rem,4.2vw,3.5rem)] leading-[1.05] text-ink">
              Verify once.
              <br />
              Mirror everywhere.
              <br />
              <span className="text-ink-muted">Pay on profits.</span>
            </h2>
            <p className="lede mt-6 max-w-lg text-base text-ink-muted">
              Pre-revenue, pre-license. The verification engine and the first
              verified profiles work today. Real traders, an RIA partnership, and
              live trading are next.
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

const QUOTES = [
  { text: '“The verification model is what allocators have been missing for a decade.”', who: 'Illustrative · multi-strategy allocator' },
  { text: '“Onboarding a verified track record took a day, not a quarter of diligence.”', who: 'Illustrative · emerging manager' },
  { text: '“Mirroring into my own account, with no lock-up, is the whole unlock.”', who: 'Illustrative · accredited investor' },
  { text: '“A record anyone can re-check is a different category of trust.”', who: 'Illustrative · risk partner' },
];

const WORKFLOWS = [
  {
    title: 'Verification, fully automated',
    body: "Pull a trader's full broker history and hash it into a chain anchored to Bitcoin.",
    window: 'verify · chain',
    mockup: <MiniChain />,
  },
  {
    title: 'Mirroring as a repeatable system',
    body: 'Every investor account follows the trader, scaled to size, position for position.',
    window: 'dashboard · mirror',
    mockup: <MiniMirror />,
  },
  {
    title: 'Risk your team can actually see',
    body: 'Replay any strategy through curated market regimes before a dollar moves.',
    window: 'stress · regime',
    mockup: <MiniEquityChart variant="shock" />,
  },
  {
    title: 'Fees that align incentives',
    body: 'Performance fees only, on a high-watermark basis. Lose money, pay nothing.',
    window: 'fees · profit-share',
    mockup: <MiniFeeBar />,
  },
];

const COMPARISON = [
  { capability: 'Track-record verification', before: 'Trust screenshots', after: 'Bitcoin-anchored chain', result: 'Tamper-evident' },
  { capability: 'Custody of funds', before: 'Pooled, locked up', after: 'Your own brokerage', result: 'Withdraw anytime' },
  { capability: 'Fee structure', before: '2-and-20, win or lose', after: 'Performance only', result: 'Aligned' },
  { capability: 'Minimum allocation', before: '$1M+ minimums', after: 'From $10K', result: 'Accessible' },
  { capability: 'Transparency', before: 'Quarterly letters', after: 'Live positions', result: 'Real-time' },
  { capability: 'Onboarding diligence', before: 'Weeks of review', after: 'Verify on day one', result: 'Instant' },
];

const CAPABILITIES = [
  { value: 'SHA-256', title: 'Every trade hashed and chained from the first fill', body: 'Edit any past trade and every downstream hash breaks, visibly.' },
  { value: 'OTS', title: 'Each chain root timestamped to Bitcoin', body: 'Anchored through OpenTimestamps, independently confirmable.' },
  { value: '$0', title: 'Never held in custody by Sisul', body: 'Allocations live in your account; we only get trade permission.' },
];

const SECURITY = [
  'Audit trail on every state change',
  'Funds never held by Sisul',
  'Hash-chained end to end',
  'Independently verifiable at /verify',
  'Signed, revocable sessions',
  'CSRF checks and API rate limits',
];

/* ── pieces ────────────────────────────────────────────────────────── */

function BigStat({ value, label }: { value: string; label: string }) {
  return (
    <div className="px-7 py-9">
      <p className="nums text-4xl font-semibold leading-none tracking-tight text-ink">{value}</p>
      <p className="mt-2.5 text-[13px] text-ink-muted">{label}</p>
    </div>
  );
}

function CompareCol({ dimension, before, after }: { dimension: string; before: string; after: string }) {
  return (
    <div className="border-t border-line pt-5">
      <p className="display text-base text-ink">{dimension}</p>
      <dl className="mt-3 space-y-1.5 text-sm">
        <div className="flex items-center justify-between gap-3">
          <dt className="text-ink-subtle">Before</dt>
          <dd className="text-ink-subtle line-through decoration-ink-subtle/40">{before}</dd>
        </div>
        <div className="flex items-center justify-between gap-3">
          <dt className="text-ink-subtle">With Sisul</dt>
          <dd className="font-semibold text-ink">{after}</dd>
        </div>
      </dl>
    </div>
  );
}

function WorkflowCard({
  title,
  body,
  window: windowLabel,
  mockup,
}: {
  title: string;
  body: string;
  window: string;
  mockup: React.ReactNode;
}) {
  return (
    <div className="flex flex-col rounded-2xl border border-line bg-canvas-card p-4">
      <ProductWindow label={windowLabel}>
        <div className="flex min-h-[80px] items-center">{mockup}</div>
      </ProductWindow>
      <div className="mt-5 px-1">
        <h3 className="text-[15px] font-semibold text-ink">{title}</h3>
        <p className="mt-2 text-[13px] leading-relaxed text-ink-muted">{body}</p>
      </div>
    </div>
  );
}

/** A real screenshot framed as a browser window. */
function BrowserShot({
  src,
  alt,
  url,
  className = '',
}: {
  src: string;
  alt: string;
  url?: string;
  className?: string;
}) {
  return (
    <div className={'overflow-hidden rounded-xl border border-line bg-canvas-card shadow-soft-lg ' + className}>
      <div className="flex items-center gap-2 border-b border-line px-4 py-2.5">
        <span className="flex gap-1.5" aria-hidden>
          <span className="h-2 w-2 rounded-full bg-ink/20" />
          <span className="h-2 w-2 rounded-full bg-ink/20" />
          <span className="h-2 w-2 rounded-full bg-ink/20" />
        </span>
        {url && <span className="ml-2 font-mono text-[11px] text-ink-subtle">{url}</span>}
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} className="block w-full" loading="lazy" />
    </div>
  );
}

/** A feature card whose visual is a real product screenshot. */
function ShotCard({ src, alt, title, body }: { src: string; alt: string; title: string; body: string }) {
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-canvas-card shadow-soft">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} className="block w-full border-b border-line" loading="lazy" />
      <div className="p-6 md:p-7">
        <h3 className="display text-xl leading-snug text-ink">{title}</h3>
        <p className="mt-2.5 leading-relaxed text-ink-muted">{body}</p>
      </div>
    </div>
  );
}

function StatQuoteCard({
  kpiLabel,
  kpiValue,
  quote,
  who,
}: {
  kpiLabel: string;
  kpiValue: string;
  quote: string;
  who: string;
}) {
  return (
    <div className="rounded-2xl border border-line bg-canvas-card p-8 shadow-soft md:p-10">
      <p className="label">{kpiLabel}</p>
      <p className="nums mt-2 text-[clamp(3rem,6vw,4.5rem)] font-semibold leading-none text-ink">{kpiValue}</p>
      <blockquote className="display mt-8 text-xl leading-snug text-ink">{quote}</blockquote>
      <figcaption className="mt-5 flex items-center gap-3 text-sm text-ink-muted">
        <span className="h-8 w-8 rounded-full border border-line bg-canvas" aria-hidden />
        {who}
      </figcaption>
    </div>
  );
}

function CompareRow({
  capability,
  before,
  after,
  result,
}: {
  capability: string;
  before: string;
  after: string;
  result: string;
}) {
  return (
    <li className="grid grid-cols-2 items-center gap-x-4 gap-y-1 px-6 py-4 md:grid-cols-[1.6fr_1fr_1fr_1fr]">
      <span className="flex items-center gap-2.5 font-medium text-ink">
        <span className="dot rounded-full bg-brand" aria-hidden />
        {capability}
      </span>
      <span className="hidden text-sm text-ink-subtle line-through decoration-ink-subtle/40 md:block">{before}</span>
      <span className="text-right text-sm text-ink-muted md:text-left">{after}</span>
      <span className="text-right text-sm font-semibold text-success">{result}</span>
    </li>
  );
}

function TickItem({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2.5">
      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-success/15 text-success" aria-hidden>
        <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth={3}>
          <path d="M20 6 9 17l-5-5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
      <span className="text-sm leading-relaxed text-ink-muted">{children}</span>
    </div>
  );
}
