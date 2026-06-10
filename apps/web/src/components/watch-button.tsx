'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

/**
 * What clicking the star should do, decided server-side:
 *   - 'ready': signed-in investor, toggle the watchlist entry.
 *   - 'needs-onboarding': signed in but no investor profile yet; watching
 *     requires one, so send them to investor onboarding (NOT /sign-in,
 *     which reads as a silent logout to an already-signed-in user).
 *   - 'signed-out': prompt sign-in.
 */
export type WatchGate = 'ready' | 'needs-onboarding' | 'signed-out';

type Props = {
  traderSlug: string;
  /** Initial state from the server. */
  initiallyWatching: boolean;
  /** What a click should do; see WatchGate. */
  gate: WatchGate;
};

/**
 * Star/unstar toggle. Visual-only when the user can't watch yet (clicking
 * routes to sign-in or investor onboarding per the gate). For signed-in
 * investors, optimistically flips the star and rolls back on error.
 */
export function WatchButton({ traderSlug, initiallyWatching, gate }: Props) {
  const router = useRouter();
  const [watching, setWatching] = useState(initiallyWatching);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle() {
    if (gate === 'signed-out') {
      router.push('/sign-in');
      return;
    }
    if (gate === 'needs-onboarding') {
      router.push('/dashboard/investor/onboarding');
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
        title={
          gate === 'needs-onboarding'
            ? 'Finish investor onboarding to start a watchlist'
            : undefined
        }
        className={
          'inline-flex items-center gap-1.5 text-sm transition-colors disabled:opacity-50 ' +
          (watching
            ? 'text-ink hover:text-ink-muted'
            : 'text-ink-muted hover:text-ink')
        }
      >
        <span aria-hidden className={'text-sm leading-none ' + (watching ? 'text-brand' : '')}>
          {watching ? '★' : '☆'}
        </span>
        <span className="text-xs font-semibold">
          {watching ? 'Watching' : 'Watch'}
        </span>
      </button>
      {error && <span className="text-[10px] text-danger">{error}</span>}
    </div>
  );
}
