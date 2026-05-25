import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { verifyTrader } from '@/lib/engine';
import { prisma } from '@/lib/db';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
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
      <main className="flex-1">
        <div className="container-narrow py-10">
          <Link href={`/t/${slug}`} className="text-sm text-ink-muted hover:text-ink">
            ← Back to profile
          </Link>
          <h1 className="text-3xl font-semibold tracking-tight mt-3">
            Verify {trader.displayName}
          </h1>
          <p className="mt-2 text-ink-muted leading-relaxed">
            What you&apos;re looking at: every trade in this trader&apos;s history, the hash
            of each trade, and the chain root. Re-hashing the trades in order must produce
            the same root. If it doesn&apos;t, something was tampered with.
          </p>

          <div className="mt-6">
            {result ? (
              <Card>
                <CardHeader>
                  <CardTitle>
                    {result.is_valid ? '✓ Chain intact' : '✗ Chain broken'}
                  </CardTitle>
                  <p className="text-sm text-ink-muted">
                    {result.is_valid
                      ? 'Every trade hash matches its expected position in the chain.'
                      : `First mismatch at trade #${result.first_mismatch_index ?? '?'}.`}
                  </p>
                </CardHeader>
                <CardContent>
                  <dl className="grid gap-3 text-sm nums">
                    <div className="grid grid-cols-3 gap-2">
                      <dt className="text-ink-subtle">Chain length</dt>
                      <dd className="col-span-2">{result.chain_length.toLocaleString()}</dd>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <dt className="text-ink-subtle">Root hash</dt>
                      <dd className="col-span-2 break-all">{result.root_hash}</dd>
                    </div>
                    {result.latest_anchor && (
                      <>
                        <div className="grid grid-cols-3 gap-2">
                          <dt className="text-ink-subtle">Anchored</dt>
                          <dd className="col-span-2">
                            {new Date(result.latest_anchor.anchored_at).toLocaleString()}
                            {result.latest_anchor.confirmed ? ' · Bitcoin-confirmed' : ' · Pending'}
                          </dd>
                        </div>
                      </>
                    )}
                  </dl>
                </CardContent>
              </Card>
            ) : (
              <Card>
                <CardHeader>
                  <CardTitle>Engine unavailable</CardTitle>
                  <p className="text-sm text-ink-muted">{engineError}</p>
                </CardHeader>
              </Card>
            )}
          </div>

          {result && result.trades.length > 0 && (
            <section className="mt-10">
              <h2 className="text-xl font-semibold tracking-tight">Trade list</h2>
              <p className="mt-2 text-sm text-ink-muted">
                Every trade in chain order. Trade #N&apos;s hash is SHA-256 of its
                canonical representation concatenated with trade #(N-1)&apos;s hash (or 64
                zeros for trade #0).
              </p>
              <div className="mt-4 overflow-x-auto rounded-lg border border-ink/10">
                <table className="w-full text-sm">
                  <thead className="bg-canvas-alt text-xs uppercase text-ink-subtle">
                    <tr>
                      <th className="text-left p-2">#</th>
                      <th className="text-left p-2">Executed</th>
                      <th className="text-left p-2">Instrument</th>
                      <th className="text-left p-2">Side</th>
                      <th className="text-right p-2">Qty</th>
                      <th className="text-right p-2">Price</th>
                      <th className="text-left p-2">Hash</th>
                    </tr>
                  </thead>
                  <tbody className="nums">
                    {result.trades.slice(0, 100).map((t) => (
                      <tr key={t.chain_index} className="border-t border-ink/5">
                        <td className="p-2 text-ink-subtle">{t.chain_index}</td>
                        <td className="p-2">{new Date(t.executed_at).toISOString().slice(0, 19).replace('T', ' ')}</td>
                        <td className="p-2 font-medium">{t.instrument}</td>
                        <td className={'p-2 ' + (t.side === 'buy' ? 'text-success' : 'text-danger')}>
                          {t.side.toUpperCase()}
                        </td>
                        <td className="p-2 text-right">{Number(t.qty).toLocaleString()}</td>
                        <td className="p-2 text-right">${Number(t.price).toFixed(2)}</td>
                        <td className="p-2 text-xs text-ink-subtle">{shortHash(t.hash, 8, 6)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {result.trades.length > 100 && (
                <p className="mt-2 text-xs text-ink-subtle">
                  Showing first 100 of {result.trades.length.toLocaleString()} trades.
                </p>
              )}
            </section>
          )}

          <div className="mt-10 border-t border-ink/10 pt-6 flex justify-between items-center">
            <p className="text-sm text-ink-muted">
              Want to verify independently? See{' '}
              <Link href="/how-it-works" className="text-accent hover:underline">
                how the chain is built
              </Link>
              .
            </p>
            <Button asChild variant="outline" size="sm">
              <Link href={`/t/${slug}`}>Back to profile</Link>
            </Button>
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
