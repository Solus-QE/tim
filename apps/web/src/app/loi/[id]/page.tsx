import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { requireSession } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { LoiSignForm } from '@/components/loi-sign-form';
import { LoiRequestSync } from '@/components/loi-request-sync';
import { fmtUsd } from '@/lib/utils';

export const metadata: Metadata = {
  title: 'Letter of Intent',
  robots: { index: false },
};

type Params = { id: string };

/**
 * Sandbox LOI view + sign page.
 *
 * The LOI is generated server-side from the intent + trader + investor rows
 * so the content matches exactly what's in the DB. Production swaps the
 * inline document for the DocuSign envelope iframe; the surrounding page
 * stays the same.
 */
export default async function LoiPage({ params }: { params: Promise<Params> }) {
  const { id } = await params;
  const { user } = await requireSession();

  const loi = await prisma.letterOfIntent.findUnique({
    where: { id },
    include: {
      allocationIntent: {
        include: {
          investor: { include: { user: { select: { email: true } } } },
          trader: true,
        },
      },
    },
  });
  if (!loi) notFound();
  if (loi.allocationIntent.investor.userId !== user.id) {
    // Don't reveal someone else's LOI. 404 acts like the page doesn't exist
    // for non-owners; we'd 403 on an API call, but here a hidden URL is fine.
    notFound();
  }

  const intent = loi.allocationIntent;
  const trader = intent.trader;
  const investor = intent.investor;
  const amountUsd = Number(intent.amountUsd);
  const feeShare = Number(trader.performanceFeeShare);
  const today = new Date();
  const signed = !!loi.signedAt;

  // If somehow the LOI exists but the intent fell back to "interest" (e.g.
  // re-expressed before signing), the ledger should read "loi_requested". We
  // no longer mutate during render, a state-changing write inside a GET gets
  // no CSRF / rate-limit guard and could be driven by a prefetch or forced
  // navigation. Instead we render read-only and mount a client component that
  // POSTs to the guarded /api/intent/loi-request route, which is ownership-
  // checked and idempotent.
  const needsLoiRequestSync = !signed && intent.status === 'interest';

  return (
    <>
      <SiteHeader />
      <main id="main" className="flex-1">
        {needsLoiRequestSync && <LoiRequestSync loiId={loi.id} />}
        <header className="border-b border-line">
          <div className="container-wide pt-14 pb-10 md:pt-16 md:pb-12">
            <h1 className="display text-3xl md:text-4xl leading-[1.05] text-ink">
              Letter of intent · {trader.displayName}
            </h1>
            <p className="mt-4 text-sm text-ink-muted">
              Non-binding indication of interest from{' '}
              <span className="text-ink">{investor.displayName}</span> for{' '}
              <span className="text-ink nums">{fmtUsd(amountUsd)}</span>.
            </p>
          </div>
        </header>

        <section>
          <div className="container-narrow py-12 md:py-14">
            <div className="border-l border-line pl-6 md:pl-10">
              <p className="text-xs italic text-ink-subtle">
                Pre-license sandbox. Non-binding.
              </p>
              <h2 className="display text-2xl md:text-3xl leading-[1.1] mt-2 text-ink">
                Letter of Intent to Allocate.
              </h2>
              <p className="text-xs text-ink-subtle mt-3 nums">{loi.id}</p>

              <hr className="my-8 border-line" />

              <div className="space-y-4 text-sm leading-relaxed text-ink">
                <p>
                  This Letter of Intent (the <strong>&ldquo;Letter&rdquo;</strong>) is
                  delivered as of {today.toLocaleDateString('en-US', { dateStyle: 'long' })}{' '}
                  by{' '}
                  <strong>{investor.displayName}</strong> (the{' '}
                  <strong>&ldquo;Investor&rdquo;</strong>) to{' '}
                  <strong>{trader.displayName}</strong> (the{' '}
                  <strong>&ldquo;Trader&rdquo;</strong>) through the Sisul platform.
                </p>

                <p>
                  <strong>1. Indicated allocation.</strong> Subject to the conditions
                  below, the Investor intends in good faith to allocate up to{' '}
                  <strong className="nums">{fmtUsd(amountUsd)}</strong> to a Separately
                  Managed Account (SMA) mirroring the Trader&apos;s strategy when the
                  platform&apos;s capital-allocation features become legally available
                  in the United States.
                </p>

                <p>
                  <strong>2. Performance fee.</strong> The Investor acknowledges that the
                  Trader receives{' '}
                  <strong className="nums">{(feeShare * 100).toFixed(0)}%</strong> of net
                  profits on a high-watermark basis, with the platform taking a
                  separately disclosed cut of that share.
                </p>

                <p>
                  <strong>3. Non-binding.</strong> This Letter does not create any
                  binding obligation to invest or to accept investment. No money is
                  moved or escrowed by signing this Letter. The Investor may withdraw
                  interest at any time before live execution begins.
                </p>

                <p>
                  <strong>4. Verification.</strong> The Investor has reviewed the
                  Trader&apos;s public profile at{' '}
                  <span className="nums text-xs">/t/{trader.publicSlug}</span> and
                  understands that the Trader&apos;s historical performance is
                  cryptographically chain-verified but is not a guarantee of future
                  results.
                </p>

                <p>
                  <strong>5. Accreditation.</strong> The Investor reaffirms accredited
                  status under SEC Rule 501 and acknowledges that formal third-party
                  verification (Parallel Markets or equivalent) will be required before
                  any actual allocation under Rule 506(c).
                </p>

                <p>
                  <strong>6. Pre-license platform.</strong> The Investor acknowledges
                  that Sisul is not currently a registered investment adviser, and that
                  this Letter is being delivered solely to gauge demand and to
                  prioritize trader onboarding. Production replaces this self-attested
                  signature flow with DocuSign envelopes that satisfy the E-SIGN Act.
                </p>
              </div>

              <hr className="my-6 border-line" />

              {signed ? (
                <div className="rounded-xl bg-success/10 border border-success/30 p-4 text-sm">
                  <p className="font-semibold text-success">Signed</p>
                  <p className="mt-1 text-ink-muted leading-relaxed">
                    {investor.displayName} signed this Letter on{' '}
                    <span className="nums text-ink/80">
                      {new Date(loi.signedAt!).toLocaleString()}
                    </span>
                    . A copy is on file with the platform; the trader will see this as a
                    strong demand signal.
                  </p>
                </div>
              ) : (
                <LoiSignForm
                  loiId={loi.id}
                  defaultName={investor.displayName}
                  investorEmail={investor.user.email}
                />
              )}
            </div>

            <div className="mt-6 flex items-center justify-between text-sm">
              <Link
                href={`/t/${trader.publicSlug}`}
                className="text-accent-muted hover:underline"
              >
                ← Back to {trader.displayName}
              </Link>
              <Link href="/dashboard" className="text-ink-muted hover:text-ink">
                Dashboard →
              </Link>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
