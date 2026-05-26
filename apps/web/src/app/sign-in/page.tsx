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
            Pre-launch sign-in is email-only — we don&apos;t yet verify ownership of the
            email you enter.
          </p>
          <div className="mt-6 rounded-md border border-warn/30 bg-warn/5 p-4 text-sm text-warn/90 max-w-md leading-relaxed">
            <strong className="text-warn">Pre-launch sandbox.</strong> Anyone who knows
            your email could sign in as you on this site. Don&apos;t use your real
            allocation amounts as anything other than non-binding signals until we ship
            magic-link auth + accredited verification. Do not reuse a password you use
            elsewhere — there isn&apos;t one here at all.
          </div>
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
