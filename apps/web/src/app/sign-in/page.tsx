import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { SignInForm } from '@/components/sign-in-form';

export const metadata: Metadata = {
  title: 'Sign in',
  robots: { index: false },
};

type SearchParams = Promise<{ error?: string }>;

const ERROR_MESSAGES: Record<string, string> = {
  link_invalid:
    'That sign-in link is invalid or has expired. Request a new one below.',
  mfa_use_password:
    'This account uses an authenticator app. Sign in with your email, password, and six-digit code.',
  server: 'Something went wrong creating your session. Please try again.',
};

const TRUST = [
  {
    title: 'Cryptographically verified track records',
    body: 'Every trade is SHA-256 chained and anchored to Bitcoin. You can re-derive any chain yourself.',
  },
  {
    title: 'Your capital stays in your brokerage',
    body: 'Allocations run as separately managed accounts in your own Alpaca account. No pooling, no custody.',
  },
  {
    title: 'Performance fees only, high-watermark',
    body: 'No management fee, nothing charged on losses. You never pay twice for the same gain.',
  },
];

export default async function SignInPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const params = await searchParams;
  const error = params.error ? ERROR_MESSAGES[params.error] : null;

  return (
    <>
      <SiteHeader />
      <main id="main" className="relative flex-1 border-b border-line">
        <div className="container-wide grid items-center gap-x-16 gap-y-12 py-16 md:py-20 lg:min-h-[78vh] lg:grid-cols-2">
          {/* Brand + trust column. */}
          <div className="hidden max-w-lg lg:block">
            <p className="kicker">For accredited US investors</p>
            <h1 className="display mt-6 text-4xl leading-[1.04] text-ink xl:text-5xl">
              Sign in to <span className="brand-text">Sisul</span>.
            </h1>
            <p className="mt-5 max-w-md text-lg leading-relaxed text-ink-muted">
              Email and password for normal access, an authenticator app for
              two-factor, or a one-time magic link for verification and recovery.
            </p>
            <ul className="mt-12 space-y-6">
              {TRUST.map(({ title, body }, i) => (
                <li key={title} className="flex gap-4">
                  <span className="display shrink-0 text-2xl leading-none text-accent-muted">
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <div>
                    <p className="text-[15px] font-semibold tracking-tight text-ink">
                      {title}
                    </p>
                    <p className="mt-1 text-sm leading-relaxed text-ink-muted">
                      {body}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          {/* Form column. */}
          <div className="w-full lg:justify-self-end">
            <div className="mx-auto w-full max-w-md">
              <div className="lg:hidden">
                <p className="kicker">Sign in</p>
                <h1 className="display mt-4 text-3xl font-bold leading-[1.1] text-ink">
                  Sign in to <span className="brand-text">Sisul</span>.
                </h1>
                <p className="mt-4 leading-relaxed text-ink-muted">
                  Email and password, an authenticator app, or a one-time magic
                  link.
                </p>
              </div>

              {error && (
                <div
                  role="alert"
                  className="mt-6 rounded-xl border border-danger/30 bg-danger/5 p-3 text-sm text-danger lg:mt-0"
                >
                  {error}
                </div>
              )}

              <div className="mt-6 rounded-xl border border-line bg-canvas-card p-6 shadow-soft md:p-7 lg:mt-0">
                <SignInForm />
              </div>

              <p className="mt-5 text-xs text-ink-subtle">
                By signing in you agree to the{' '}
                <Link
                  href="/legal/terms"
                  className="underline underline-offset-4 decoration-line hover:text-ink"
                >
                  Terms of Use
                </Link>
                ,{' '}
                <Link
                  href="/legal/privacy"
                  className="underline underline-offset-4 decoration-line hover:text-ink"
                >
                  Privacy Policy
                </Link>
                , and{' '}
                <Link
                  href="/legal/regulatory"
                  className="underline underline-offset-4 decoration-line hover:text-ink"
                >
                  regulatory disclosures
                </Link>
                .
              </p>
            </div>
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
