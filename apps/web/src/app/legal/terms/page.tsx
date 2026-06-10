import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';

export const metadata: Metadata = {
  title: 'Terms of use',
  description:
    'The terms that govern use of the Sisul website and pre-launch platform.',
};

const EFFECTIVE_DATE = 'June 9, 2026';

export default function TermsPage() {
  return (
    <>
      <SiteHeader />
      <main id="main" className="flex-1">
        <article className="container-narrow py-16 md:py-20">
          <p className="label">Legal</p>
          <h1 className="display text-2xl md:text-[2.5rem] leading-[1.1] tracking-tight mt-4 text-ink max-w-2xl">
            Terms of use.
          </h1>
          <p className="mt-6 text-ink-muted leading-relaxed text-base md:text-lg max-w-2xl">
            These terms govern your use of the Sisul website and the
            pre-launch platform. By using the site or creating an account you
            agree to them. If you do not agree, do not use the service.
          </p>
          <p className="nums mt-4 text-xs text-ink-subtle">
            Effective date: {EFFECTIVE_DATE}
          </p>

          <Section title="What the service is today">
            <p>
              Sisul is a pre-launch, pre-license platform. The verification
              engine, marketplace, dashboards, and paper-trading simulation
              work today, but no real money moves, no allocations execute, and
              every &quot;allocate&quot; or &quot;subscribe&quot; action is a
              non-binding expression of interest. Demo profiles are seeded
              with synthetic data and are labeled DEMO wherever they appear.
              The full regulatory position is described on the{' '}
              <Link href="/legal/regulatory" className="text-accent-muted underline underline-offset-4 hover:text-ink">
                regulatory status page
              </Link>
              .
            </p>
          </Section>

          <Section title="No investment advice, no offer">
            <p>
              Nothing on this site is investment, legal, tax, or accounting
              advice, and nothing on it is an offer to sell or a solicitation
              of an offer to buy any security. Performance figures shown for
              demo profiles are synthetic. Past performance, real or
              simulated, does not guarantee future results, and investments
              involve risk of loss. You are responsible for your own
              decisions.
            </p>
          </Section>

          <Section title="Eligibility and accounts">
            <p>
              You must be at least 18 years old and able to form a binding
              contract to use the service. You are responsible for the
              accuracy of the information you provide, for keeping your
              credentials confidential, and for everything that happens under
              your account. Tell us promptly if you believe your account has
              been compromised.
            </p>
          </Section>

          <Section title="Acceptable use">
            <p>You agree not to:</p>
            <ul className="list-disc space-y-2 pl-5">
              <li>
                misrepresent your identity, your accreditation status, or a
                trading record;
              </li>
              <li>
                attempt to tamper with, forge, or misrepresent any hash chain
                or verification artifact;
              </li>
              <li>
                probe, scan, overload, or otherwise attack the service, or
                access data that is not yours;
              </li>
              <li>
                scrape or republish platform data at scale without written
                permission;
              </li>
              <li>use the service to violate any law or regulation.</li>
            </ul>
            <p>
              We may suspend or terminate accounts that violate these terms.
            </p>
          </Section>

          <Section title="Intellectual property">
            <p>
              The service, including its software, design, and content we
              created, belongs to Sisul and its licensors. You keep the rights
              to the information you submit, and you grant us the license
              needed to operate the service with it, including displaying a
              trader&apos;s verified track record on their public profile as
              they configure it. Verification artifacts (hashes, chain roots,
              timestamps) are mathematical facts derived from your data and
              may remain publicly verifiable by design.
            </p>
          </Section>

          <Section title="Third-party services">
            <p>
              Parts of the service depend on third parties, including Alpaca
              (brokerage data and paper trading) and OpenTimestamps with the
              Bitcoin blockchain (timestamp anchoring). Their services are
              governed by their own terms, and we are not responsible for
              them.
            </p>
          </Section>

          <Section title="Disclaimers">
            <p>
              The service is provided &quot;as is&quot; and &quot;as
              available,&quot; without warranties of any kind, express or
              implied, including merchantability, fitness for a particular
              purpose, and non-infringement. We do not warrant that the
              service will be uninterrupted, error-free, or secure, and a
              chain verification result describes the integrity of recorded
              data, not the future behavior of any trader.
            </p>
          </Section>

          <Section title="Limitation of liability">
            <p>
              To the maximum extent permitted by law, Sisul and the people who
              build it will not be liable for any indirect, incidental,
              special, consequential, or punitive damages, or for lost
              profits, revenues, data, or goodwill, arising out of or related
              to your use of the service. To the extent any liability is not
              excludable, our total liability is limited to one hundred US
              dollars or the amount you paid us in the past twelve months,
              whichever is greater. Some jurisdictions do not allow certain
              limitations, so parts of this section may not apply to you.
            </p>
          </Section>

          <Section title="Indemnification">
            <p>
              You agree to indemnify and hold Sisul harmless from claims,
              damages, and expenses (including reasonable attorneys&apos;
              fees) arising from your violation of these terms or your misuse
              of the service.
            </p>
          </Section>

          <Section title="Governing law">
            <p>
              These terms are governed by the laws of the State of [State],
              without regard to its conflict-of-law rules, and disputes will
              be resolved in the state or federal courts located there. The
              governing state will be fixed in this document before launch.
            </p>
          </Section>

          <Section title="Changes">
            <p>
              We may update these terms as the product evolves. When we do,
              we will update the effective date above, and for material
              changes we will provide more prominent notice. Continuing to
              use the service after a change takes effect means the updated
              terms apply.
            </p>
          </Section>

          <Section title="Contact">
            <p>
              Questions about these terms can be sent through the{' '}
              <Link
                href="/contact?topic=legal"
                className="text-accent-muted underline underline-offset-4 hover:text-ink"
              >
                contact form
              </Link>
              .
            </p>
          </Section>
        </article>
      </main>
      <SiteFooter />
    </>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-12 space-y-4 text-ink-muted leading-relaxed border-t border-line pt-8">
      <h2 className="text-lg md:text-xl font-medium text-ink tracking-tight">{title}</h2>
      {children}
    </section>
  );
}
