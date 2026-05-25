import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';

export default function TraderNotFound() {
  return (
    <>
      <SiteHeader />
      <main className="flex-1">
        <div className="container-narrow py-24 text-center">
          <p className="text-xs uppercase tracking-widest text-ink-subtle font-semibold">
            404
          </p>
          <h1 className="mt-3 text-3xl md:text-4xl font-semibold tracking-tight">
            No trader by that name.
          </h1>
          <p className="mt-4 text-ink-muted">
            The profile slug you visited isn&apos;t registered on tim. They may have paused
            their profile, or this might be a typo.
          </p>
          <div className="mt-8 flex justify-center gap-3">
            <Button asChild>
              <Link href="/">Back to homepage</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/t/demo-quantflow">See the demo trader</Link>
            </Button>
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
