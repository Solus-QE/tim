import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';

export const metadata: Metadata = {
  title: 'Accessibility',
  description:
    'Sisul\'s accessibility conformance target, the measures behind it, and how to report an accessibility issue.',
};

const STATEMENT_DATE = 'June 9, 2026';

export default function AccessibilityPage() {
  return (
    <>
      <SiteHeader />
      <main id="main" className="flex-1">
        <article className="container-narrow py-16 md:py-20">
          <p className="label">Legal</p>
          <h1 className="display text-2xl md:text-[2.5rem] leading-[1.1] tracking-tight mt-4 text-ink max-w-2xl">
            Accessibility statement.
          </h1>
          <p className="mt-6 text-ink-muted leading-relaxed text-base md:text-lg max-w-2xl">
            We want everyone to be able to read a track record, check a chain,
            and use this product. Sisul targets conformance with the Web
            Content Accessibility Guidelines (WCAG) 2.1, Level AA, across the
            public site and the signed-in application.
          </p>
          <p className="nums mt-4 text-xs text-ink-subtle">
            Statement date: {STATEMENT_DATE}
          </p>

          <Section title="Measures we take">
            <ul className="list-disc space-y-2 pl-5">
              <li>
                Semantic landmarks on every page, a skip-to-content link, and a
                logical heading structure.
              </li>
              <li>
                Full keyboard operability: navigation menus open and close with
                the keyboard (including Escape), and every interactive element
                shows a visible focus indicator in both themes.
              </li>
              <li>
                Color contrast tuned to meet AA ratios in both the light and
                dark themes, with color never the only carrier of meaning
                (gains and losses are also signed and labeled).
              </li>
              <li>
                Motion that respects you: every animation collapses under the
                &quot;reduce motion&quot; system setting, the screenshot
                carousel has a visible stop control and pauses on hover and
                focus, and the decorative dot effect disables itself entirely
                for reduced motion and touch devices.
              </li>
              <li>
                Labeled forms with screen-reader announcements for errors and
                status changes, and text alternatives on meaningful images.
              </li>
              <li>
                Both a light and a dark theme, switchable at any time from the
                header.
              </li>
            </ul>
          </Section>

          <Section title="Known limitations">
            <ul className="list-disc space-y-2 pl-5">
              <li>
                Interactive charts (equity curves, stress paths) are
                pointer-driven visualizations. Each one is paired with the
                underlying figures in text, and we are working on richer
                keyboard access to the chart data itself.
              </li>
              <li>
                Product screenshots on the landing page summarize their content
                in captions and alt text rather than exposing every detail in
                the image.
              </li>
            </ul>
          </Section>

          <Section title="Feedback">
            <p>
              If you hit a barrier anywhere on this site, please tell us
              through the{' '}
              <Link
                href="/contact?topic=accessibility"
                className="text-accent-muted underline underline-offset-4 hover:text-ink"
              >
                contact form
              </Link>
              . Reports go to the people who build the product, and we
              prioritize fixes to anything that blocks core tasks.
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
