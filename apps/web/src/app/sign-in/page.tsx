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
        <div className="container-narrow py-20 md:py-24">
          <h1 className="display text-3xl md:text-4xl leading-[1.05] text-ink">
            Sign in to tim.
          </h1>
          <p className="mt-5 text-ink-muted max-w-lg leading-relaxed">
            Pre-launch sign-in is email-only — we don&apos;t yet verify ownership of the
            address you enter. Treat anything you do here as a sandbox: don&apos;t reuse
            a real password (there isn&apos;t one anyway), and don&apos;t commit to
            allocation amounts as anything but non-binding signals.
          </p>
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
