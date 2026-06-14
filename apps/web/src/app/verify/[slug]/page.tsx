import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { verifyTrader } from '@/lib/engine';
import { prisma } from '@/lib/db';
import { Button } from '@/components/ui/button';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { CornerTicks } from '@/components/ui/corner-ticks';
import { shortHash } from '@/lib/utils';

type Params = { slug: string };

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { slug } = await params;
  return {
    title: `Verify ${slug}`,
    robots: { index: false },
  };
}

export default async function VerifyPage({ params }: { params: Promise<Params> }) {
  const { slug } = await params;
  const trader = await prisma.traderProfile.findUnique({ where: { publicSlug: slug } });
  if (!trader) notFound();

  let result: Awaited<ReturnType<typeof verifyTrader>> | null = null;
  let engineError: string | null = null;
  try {
    result = await verifyTrader(slug);
  } catch (err) {
    engineError = err instanceof Error ? err.message : 'engine unavailable';
  }

  return (
    <>
      <SiteHeader />
      <main id="main" className="flex-1">
        <div className="container-narrow py-12">
          <Link
            href={`/t/${slug}`}
            className="rise inline-block text-sm text-ink-muted hover:text-ink transition-colors"
            style={{ animationDelay: '20ms' }}
          >
            ← Back to profile
          </Link>
          <p className="kicker rise mt-8" style={{ animationDelay: '60ms' }}>
            Verification
          </p>
          <h1
            className="display rise text-3xl md:text-4xl leading-[1.05] mt-4 text-ink"
            style={{ animationDelay: '140ms' }}
          >
            Verify {trader.displayName}.
          </h1>
          <p
            className="rise mt-4 text-ink-muted leading-relaxed max-w-2xl"
            style={{ animationDelay: '240ms' }}
          >
            What you&apos;re looking at: every trade in this trader&apos;s history, the
            hash of each trade, and the chain root. Re-hashing the trades in order must
            produce the same root. If it doesn&apos;t, something was tampered with.
          </p>
          <div aria-hidden className="ruler rise mt-8" style={{ animationDelay: '320ms' }} />

          <div className="group relative mt-8">
            <CornerTicks />
            {result ? (
              <ChainStatusCard
                isValid={result.is_valid}
                chainLength={result.chain_length}
                rootHash={result.root_hash}
                firstMismatch={result.first_mismatch_index}
                anchorRootMatch={result.anchor_root_match ?? null}
                anchor={result.latest_anchor}
              />
            ) : (
              <div className="rounded-xl border border-line bg-canvas-card p-6">
                <p className="font-semibold text-ink">Engine unavailable</p>
                <p className="text-sm text-ink-muted mt-1">{engineError}</p>
              </div>
            )}
          </div>

          {result && result.trades.length > 0 && (
            <section className="mt-14">
              <span className="label">Chain</span>
              <h2 className="display mt-3 text-2xl md:text-3xl leading-[1.1] text-ink">
                Trade list.
              </h2>
              <p className="mt-3 text-sm text-ink-muted leading-relaxed max-w-2xl">
                Every trade in chain order. Trade #N&apos;s hash is SHA-256 of its
                canonical representation concatenated with trade #(N−1)&apos;s hash (or 64
                zeros for trade #0).
              </p>
              <div className="mt-5 overflow-x-auto rounded-xl border border-line bg-canvas-card">
                <table className="w-full text-sm">
                  <thead className="bg-canvas-alt/50">
                    <tr className="text-[10px] uppercase tracking-[0.18em] text-ink-subtle font-medium">
                      <th className="text-left p-3">#</th>
                      <th className="text-left p-3">Executed</th>
                      <th className="text-left p-3">Instrument</th>
                      <th className="text-left p-3">Side</th>
                      <th className="text-right p-3">Qty</th>
                      <th className="text-right p-3">Price</th>
                      <th className="text-left p-3">Hash</th>
                    </tr>
                  </thead>
                  <tbody className="nums">
                    {result.trades.slice(0, 100).map((t) => (
                      <tr
                        key={t.chain_index}
                        className="border-t border-line hover:bg-ink/[0.03] transition-colors"
                      >
                        <td className="p-3 text-ink-subtle">{t.chain_index}</td>
                        <td className="p-3 text-ink-muted">
                          {new Date(t.executed_at)
                            .toISOString()
                            .slice(0, 19)
                            .replace('T', ' ')}
                        </td>
                        <td className="p-3 font-medium text-ink">{t.instrument}</td>
                        <td
                          className={
                            'p-3 text-[10px] uppercase tracking-wider font-semibold ' +
                            (t.side === 'buy' ? 'text-success' : 'text-danger')
                          }
                        >
                          {t.side}
                        </td>
                        <td className="p-3 text-right text-ink">
                          {Number(t.qty).toLocaleString()}
                        </td>
                        <td className="p-3 text-right text-ink">
                          ${Number(t.price).toFixed(2)}
                        </td>
                        <td className="p-3 text-xs text-ink-subtle">
                          {shortHash(t.hash, 8, 6)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {result.trades.length > 100 && (
                <p className="mt-3 text-xs text-ink-subtle">
                  Showing first 100 of {result.trades.length.toLocaleString()} trades.
                </p>
              )}
            </section>
          )}

          <div className="mt-12 pt-6 border-t border-line flex flex-wrap justify-between items-center gap-3">
            <p className="text-sm text-ink-muted">
              Want to verify independently? See{' '}
              <Link href="/how-it-works" className="text-accent-muted underline underline-offset-4 hover:text-ink">
                how the chain is built
              </Link>
              , or download the chain as JSON to re-hash offline.
            </p>
            <div className="flex items-center gap-2">
              <Button asChild variant="outline" size="sm">
                <a href={`/api/verify/${slug}`} download>
                  Download proof (JSON)
                </a>
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link href={`/t/${slug}`}>Back to profile</Link>
              </Button>
            </div>
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}

function ChainStatusCard({
  isValid,
  chainLength,
  rootHash,
  firstMismatch,
  anchorRootMatch,
  anchor,
}: {
  isValid: boolean;
  chainLength: number;
  rootHash: string;
  firstMismatch: number | null;
  anchorRootMatch: boolean | null;
  anchor: {
    anchored_at: string;
    confirmed: boolean;
    status?: 'stub' | 'pending' | 'bitcoin' | null;
    bitcoin_height?: number | null;
  } | null;
}) {
  if (!isValid) {
    // Distinguish a chain-internal break from an anchor mismatch: the latter
    // means the trades re-hash consistently but their root no longer matches
    // the OpenTimestamps anchor recorded earlier (history altered post-anchor).
    const anchorMismatch = firstMismatch === null && anchorRootMatch === false;
    return (
      <div className="rounded-xl border border-danger/30 bg-danger/5 p-6">
        <div className="flex items-start gap-4">
          <div className="rounded-xl bg-danger/10 border border-danger/30 px-2.5 py-1.5">
            <span className="font-mono text-lg leading-none text-danger" aria-hidden>✕</span>
          </div>
          <div className="flex-1">
            <p className="text-lg font-semibold text-danger tracking-tight">
              {anchorMismatch ? 'Anchor mismatch' : 'Chain broken'}
            </p>
            <p className="text-sm text-ink-muted mt-1.5 leading-relaxed">
              {anchorMismatch
                ? 'The trades re-hash consistently, but the chain root no longer matches the OpenTimestamps anchor recorded earlier. The history was altered after it was anchored. Do not treat any performance metric from this trader as verified.'
                : `First mismatch at trade #${firstMismatch ?? '?'}. Do not treat any performance metric from this trader as verified.`}
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-success/30 bg-success/5 p-6">
      <div className="flex items-start gap-4">
        <div className="rounded-xl bg-success/10 border border-success/30 px-2.5 py-1.5">
          <span className="font-mono text-lg leading-none text-success" aria-hidden>✓</span>
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-lg font-semibold text-success tracking-tight">Chain intact</p>
          <p className="text-sm text-ink-muted mt-1.5 leading-relaxed">
            Every trade hash matches its expected position in the chain.
          </p>
          <dl className="mt-5 grid gap-x-6 gap-y-3 sm:grid-cols-3 text-sm">
            <div>
              <dt className="text-[10px] uppercase tracking-[0.18em] text-ink-subtle font-medium">
                Chain length
              </dt>
              <dd className="mt-1 nums font-semibold text-ink">
                {chainLength.toLocaleString()}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-[10px] uppercase tracking-[0.18em] text-ink-subtle font-medium flex items-center gap-1.5 font-mono">
                <span aria-hidden>#</span>
                Root hash
              </dt>
              <dd className="mt-1 nums text-xs text-ink/80 break-all leading-relaxed">
                {rootHash}
              </dd>
            </div>
            {anchor && (
              <div className="sm:col-span-3 pt-3 border-t border-success/20">
                <dt className="text-[10px] uppercase tracking-[0.18em] text-ink-subtle font-medium">
                  Timestamp anchor
                </dt>
                <dd className="mt-1 text-sm text-ink-muted">
                  Anchored at{' '}
                  <span className="nums text-ink/80">
                    {new Date(anchor.anchored_at).toLocaleString()}
                  </span>{' '}
                  · <AnchorStatusLabel anchor={anchor} />
                </dd>
              </div>
            )}
          </dl>
        </div>
      </div>
    </div>
  );
}

function AnchorStatusLabel({
  anchor,
}: {
  anchor: {
    confirmed: boolean;
    status?: 'stub' | 'pending' | 'bitcoin' | null;
    bitcoin_height?: number | null;
  };
}) {
  // Fall back to the boolean when status is absent (older cached responses).
  const status = anchor.status ?? (anchor.confirmed ? 'bitcoin' : 'pending');
  if (status === 'bitcoin') {
    return (
      <span className="text-success font-medium">
        Confirmed in Bitcoin block{' '}
        {anchor.bitcoin_height != null ? anchor.bitcoin_height.toLocaleString() : '-'}
      </span>
    );
  }
  if (status === 'stub') {
    return <span className="text-ink-subtle">Local dev anchor, not anchored to Bitcoin</span>;
  }
  return <span className="text-warn">Pending Bitcoin confirmation</span>;
}
