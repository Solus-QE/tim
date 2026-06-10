'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';

/**
 * Root error boundary. Next.js renders this when a server or client error
 * escapes a page. We log to console (which Sentry will pick up in prod
 * once wired) and show a calm fallback. Importantly we DO NOT show the
 * error message, leaking stack traces or DB errors to the user is the
 * default behavior we're overriding here.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Production logging gets this; the digest is the Next-internal
    // correlation id so support can find the matching server log.
    console.error('Application error', { message: error.message, digest: error.digest });
  }, [error]);

  return (
    <main id="main" className="flex-1">
      <div className="container-narrow py-28 md:py-36 text-center">
        <p className="nums text-ink-subtle text-sm tracking-[0.25em]">500</p>
        <h1 className="display mt-5 text-5xl md:text-6xl leading-[1.02] text-ink">
          Something went wrong.
        </h1>
        <p className="mt-6 text-ink-muted max-w-md mx-auto leading-relaxed">
          We logged the error and will look at it. If this keeps happening, send the
          reference below in a note and we&apos;ll dig in.
        </p>
        {error.digest && (
          <p className="mt-4 text-xs text-ink-subtle nums">ref: {error.digest}</p>
        )}
        <div className="mt-9 flex items-center justify-center gap-3 flex-wrap">
          <Button onClick={reset} size="lg">
            Try again
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link href="/">Back to homepage</Link>
          </Button>
        </div>
      </div>
    </main>
  );
}
