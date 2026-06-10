import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';

export const metadata: Metadata = {
  title: 'Regulatory status',
  description: 'Where Sisul stands with the SEC, what we are doing today, and what is gating live trading.',
};

export default function RegulatoryPage() {
  return (
    <>
      <SiteHeader />
      <main id="main" className="flex-1">
        <article className="container-narrow py-16 md:py-20">
          <p className="label">Legal</p>
          <h1 className="display text-2xl md:text-[2.5rem] leading-[1.1] tracking-tight mt-4 text-ink">
            Regulatory status
          </h1>
          <p className="mt-6 text-ink-muted leading-relaxed text-base md:text-lg max-w-2xl">
            Sisul is pre-launch and pre-license. We want to be specific about what that
            means.
          </p>

          <section className="mt-12 space-y-4 text-ink-muted leading-relaxed border-t border-line pt-8">
            <h2 className="text-lg md:text-xl font-medium text-ink tracking-tight">What we are today</h2>
            <p>
              Sisul is a software platform under active development. We are <strong>not</strong> currently a
              Registered Investment Adviser (RIA) with the SEC or any state regulator. We
              are <strong>not</strong> currently soliciting capital, accepting capital, executing trades on
              behalf of any user, or charging fees of any kind.
            </p>
            <p>
              What we are doing: building the verification infrastructure, the marketplace
              UI, and the operational tooling that will be needed when we are licensed.
              Onboarding traders and accredited investors to a waitlist. Demonstrating the
              technology with clearly-marked synthetic data (the demo trader).
            </p>
          </section>

          <section className="mt-12 space-y-4 text-ink-muted leading-relaxed border-t border-line pt-8">
            <h2 className="text-lg md:text-xl font-medium text-ink tracking-tight">What is gating live trading</h2>
            <p>
              Two things have to be in place before any real capital moves through Sisul:
            </p>
            <ol className="list-decimal pl-6 space-y-2">
              <li>
                <strong>RIA registration.</strong> Either through direct SEC/state registration of the Sisul
                entity, or through an umbrella arrangement with an existing RIA partner. We
                are actively pursuing both paths.
              </li>
              <li>
                <strong>Series 65 licensure</strong> of at least one Investment Adviser
                Representative within the firm. This is the principal regulatory bottleneck for
                individual founders and the primary near-term focus.
              </li>
            </ol>
            <p>
              Until both are in place, every part of the platform that involves actual money
              movement is disabled, and the legal structure here is the limiting factor, not
              the engineering.
            </p>
          </section>

          <section className="mt-12 space-y-4 text-ink-muted leading-relaxed border-t border-line pt-8">
            <h2 className="text-lg md:text-xl font-medium text-ink tracking-tight">What this is <em>not</em></h2>
            <ul className="list-disc pl-6 space-y-2">
              <li>This is not an offer to sell securities or a solicitation of any investment.</li>
              <li>The performance shown on demo profiles is synthetic and clearly marked.</li>
              <li>No statement on this site should be construed as personalized investment advice.</li>
              <li>
                Past performance, even fully verified past performance, does not guarantee
                future results. Investments involve substantial risk of loss including possible
                loss of principal.
              </li>
            </ul>
          </section>

          <section className="mt-12 space-y-4 text-ink-muted leading-relaxed border-t border-line pt-8">
            <h2 className="text-lg md:text-xl font-medium text-ink tracking-tight">Questions or concerns</h2>
            <p>
              If you are a regulator, an existing RIA, or a prospective user with a question
              about our structure, we want to talk. Reach out via the{' '}
              <Link
                href="/contact?topic=regulatory"
                className="text-accent-muted underline underline-offset-4 hover:text-ink"
              >
                contact form
              </Link>{' '}
              and we&apos;ll respond personally.
            </p>
          </section>

          <p className="mt-10 text-xs text-ink-subtle">
            Last updated: {new Date().toISOString().slice(0, 10)}
          </p>
        </article>
      </main>
      <SiteFooter />
    </>
  );
}
