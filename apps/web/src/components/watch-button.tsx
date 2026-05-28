'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Star } from 'lucide-react';

type Props = {
  traderSlug: string;
  /** Initial state from the server. */
  initiallyWatching: boolean;
  /** When false, click prompts sign-in instead of toggling. */
  canWatch: boolean;
};

/**
 * Star/unstar toggle. Visual-only when the user isn't signed in (clicking
 * routes to sign-in). For signed-in investors, optimistically flips the
 * star and rolls back on error.
 */
export function WatchButton({ traderSlug, initiallyWatching, canWatch }: Props) {
  const router = useRouter();
  const [watching, setWatching] = useState(initiallyWatching);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle() {
    if (!canWatch) {
      router.push('/sign-in');
      return;
    }
    if (busy) return;

    // Optimistic flip.
    const next = !watching;
    setWatching(next);
    setBusy(true);
    setError(null);

    try {
      const res = await fetch('/api/watchlist', {
        method: next ? 'POST' : 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ traderSlug }),
      });
      const body = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !body.ok) {
        // Roll back.
        setWatching(!next);
        setError(body.error ?? `Request failed (${res.status})`);
      } else {
        router.refresh();
      }
    } catch (err) {
      setWatching(!next);
      setError(err instanceof Error ? err.message : 'Network error.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="inline-flex flex-col items-end gap-0.5">
      <button
        type="button"
        onClick={toggle}
        disabled={busy}
        aria-pressed={watching}
        aria-label={watching ? 'Remove from watchlist' : 'Add to watchlist'}
        className={
          'inline-flex items-center gap-1.5 text-sm transition-colors disabled:opacity-50 ' +
          (watching
            ? 'text-ink hover:text-ink-muted'
            : 'text-ink-muted hover:text-ink')
        }
      >
        <Star
          className={
            'h-4 w-4 transition-all ' + (watching ? 'fill-ink stroke-ink' : 'fill-none')
          }
          aria-hidden
        />
        <span className="text-xs uppercase tracking-wider">
          {watching ? 'Watching' : 'Watch'}
        </span>
      </button>
      {error && <span className="text-[10px] text-danger">{error}</span>}
    </div>
  );
}
