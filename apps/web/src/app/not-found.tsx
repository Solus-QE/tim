import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';

export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main className="flex-1">
        <div className="container-narrow py-24 text-center">
          <p className="text-xs uppercase tracking-widest text-ink-subtle font-semibold">404</p>
          <h1 className="mt-3 text-3xl md:text-4xl font-semibold tracking-tight">
            Nothing here.
          </h1>
          <p className="mt-4 text-ink-muted">
            The page you visited doesn&apos;t exist on tim.
          </p>
          <div className="mt-8">
            <Button asChild>
              <Link href="/">Back to homepage</Link>
            </Button>
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
