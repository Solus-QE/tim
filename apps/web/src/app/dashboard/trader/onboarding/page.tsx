import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { requireSession } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { TraderOnboardingForm } from '@/components/trader-onboarding-form';

export const metadata: Metadata = {
  title: 'Create trader profile',
  robots: { index: false },
};

export default async function TraderOnboardingPage() {
  const { user } = await requireSession();
  const existing = await prisma.traderProfile.findUnique({ where: { userId: user.id } });
  if (existing) redirect(`/t/${existing.publicSlug}`);

  return (
    <>
      <SiteHeader />
      <main id="main" className="flex-1">
        <div className="container-narrow py-12">
          <p className="text-xs uppercase tracking-widest text-ink-subtle font-semibold">
            Trader onboarding
          </p>
          <h1 className="text-3xl font-semibold tracking-tight mt-2">
            Create your trader profile
          </h1>
          <p className="mt-3 text-ink-muted leading-relaxed">
            We&apos;ll pull your executions directly from Alpaca, hash and chain them, and
            create a public, verifiable profile. Broker-sourced only. User-pasted trade
            lists would defeat the whole verification thesis. New profiles publish in{' '}
            <em>pending_verification</em> status; an admin approves before you appear in
            the marketplace.
          </p>
          <div className="mt-8">
            <TraderOnboardingForm defaultEmail={user.email} />
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
