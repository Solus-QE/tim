import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { requireSession } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { InvestorOnboardingForm } from '@/components/investor-onboarding-form';

export const metadata: Metadata = {
  title: 'Create investor profile',
  robots: { index: false },
};

export default async function InvestorOnboardingPage() {
  const { user } = await requireSession();
  const existing = await prisma.investorProfile.findUnique({ where: { userId: user.id } });
  if (existing) redirect('/dashboard');

  return (
    <>
      <SiteHeader />
      <main id="main" className="flex-1">
        <div className="container-narrow py-12">
          <p className="text-xs uppercase tracking-widest text-ink-subtle font-semibold">
            Investor onboarding
          </p>
          <h1 className="text-3xl font-semibold tracking-tight mt-2">Create your investor profile</h1>
          <p className="mt-3 text-ink-muted leading-relaxed">
            Two questions. We&apos;ll use this to personalize the marketplace and to verify
            your accredited status before any allocation goes live. You can update either
            answer later.
          </p>
          <div className="mt-8">
            <InvestorOnboardingForm />
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
