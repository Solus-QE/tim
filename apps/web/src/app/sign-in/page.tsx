import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { SignInForm } from '@/components/sign-in-form';

export const metadata: Metadata = {
  title: 'Sign in',
  robots: { index: false },
};

export default function SignInPage() {
  return (
    <>
      <SiteHeader />
      <main className="flex-1">
        <div className="container-narrow py-16">
          <h1 className="text-3xl font-semibold tracking-tight">Sign in to tim</h1>
          <p className="mt-3 text-ink-muted">
            Pre-launch sign-in is email-only. No password to remember; we&apos;ll harden this
            to magic-link auth before anything touches money.
          </p>
          <div className="mt-8 max-w-md">
            <SignInForm />
          </div>
          <p className="mt-6 text-sm text-ink-subtle">
            By signing in you agree to the{' '}
            <Link href="/legal/regulatory" className="underline">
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
