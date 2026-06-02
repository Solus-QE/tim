import type { Metadata } from 'next';
import Link from 'next/link';
import { Landmark, Percent, ShieldCheck } from 'lucide-react';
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
  server: 'Something went wrong creating your session. Please try again.',
};

const TRUST = [
  {
    icon: ShieldCheck,
    title: 'Cryptographically verified track records',
    body: 'Every trade is SHA-256 chained and anchored to Bitcoin. You can re-derive any chain yourself.',
  },
  {
    icon: Landmark,
    title: 'Your capital stays in your brokerage',
    body: 'Allocations run as separately managed accounts in your own Alpaca account — no pooling, no custody.',
  },
  {
    icon: Percent,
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
      <main className="flex-1 border-b border-line">
        <div className="container-wide grid items-center gap-x-16 gap-y-12 py-16 md:py-20 lg:min-h-[78vh] lg:grid-cols-2">
          {/* Brand + trust column — fills the space the old layout left empty. */}
          <div className="hidden max-w-lg lg:block">
            <p className="label">Accredited US investors · verified traders</p>
            <h1 className="display mt-6 text-4xl leading-[1.04] text-ink xl:text-5xl">
              Sign in to tim.
            </h1>
            <p className="mt-5 max-w-md leading-relaxed text-ink-muted">
              Email and password for normal access, an authenticator app for
              two-factor, or a one-time magic link for verification and recovery.
            </p>
            <ul className="mt-12 space-y-7">
              {TRUST.map(({ icon: Icon, title, body }) => (
                <li key={title} className="flex gap-4">
                  <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-line-strong bg-canvas-alt text-accent">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-[15px] font-medium tracking-tight text-ink">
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
                <h1 className="display text-3xl leading-[1.05] text-ink">
                  Sign in to tim.
                </h1>
                <p className="mt-4 leading-relaxed text-ink-muted">
                  Email and password, an authenticator app, or a one-time magic
                  link.
                </p>
              </div>

              {error && (
                <div
                  role="alert"
                  className="mt-6 rounded-md border border-danger/30 bg-danger/5 p-3 text-sm text-danger lg:mt-0"
                >
                  {error}
                </div>
              )}

              <div className="mt-6 rounded-xl border border-line-strong bg-canvas-alt/50 p-6 shadow-[0_1px_0_0_rgba(232,230,225,0.04)] md:p-7 lg:mt-0">
                <SignInForm />
              </div>

              <p className="mt-5 text-xs italic text-ink-subtle">
                By signing in you agree to the{' '}
                <Link
                  href="/legal/regulatory"
                  className="not-italic underline underline-offset-4 decoration-line hover:text-ink"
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
