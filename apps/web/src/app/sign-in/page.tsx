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
  server: 'Something went wrong creating your session. Please try again.',
};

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
      <main className="flex-1">
        <div className="container-narrow py-20 md:py-24">
          <h1 className="display text-3xl md:text-4xl leading-[1.05] text-ink">
            Sign in to tim.
          </h1>
          <p className="mt-5 text-ink-muted max-w-lg leading-relaxed">
            Pre-launch sign-in is email-only. The magic-link path verifies you control
            the inbox; the direct path is dev-only and goes away before money moves.
            Either way, don&apos;t treat allocation amounts here as anything but
            non-binding signals.
          </p>
          {error && (
            <div
              role="alert"
              className="mt-6 max-w-md rounded-md border border-danger/30 bg-danger/5 p-3 text-sm text-danger"
            >
              {error}
            </div>
          )}
          <div className="mt-10 max-w-md">
            <SignInForm />
          </div>
          <p className="mt-6 text-xs text-ink-subtle italic">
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
      </main>
      <SiteFooter />
    </>
  );
}
