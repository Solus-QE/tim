import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';

export default function TraderNotFound() {
  return (
    <>
      <SiteHeader />
      <main id="main" className="flex-1">
        <div className="container-narrow py-28 md:py-36 text-center">
          <p className="nums text-ink-subtle text-sm tracking-[0.25em]">404</p>
          <h1 className="display mt-5 text-4xl md:text-6xl leading-[1.02] text-ink">
            No trader by that name.
          </h1>
          <p className="mt-6 text-ink-muted max-w-md mx-auto leading-relaxed">
            The profile slug you visited isn&apos;t registered on Sisul. They may have paused
            their profile, or this might be a typo.
          </p>
          <div className="mt-9 flex items-center justify-center gap-3 flex-wrap">
            <Button asChild size="lg">
              <Link href="/marketplace">Browse marketplace</Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/t/demo-quantflow">See the demo trader</Link>
            </Button>
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
