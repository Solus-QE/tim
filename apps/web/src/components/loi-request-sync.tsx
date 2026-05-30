'use client';

import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';

type Props = {
  /** The LOI being viewed. */
  loiId: string;
};

/**
 * Reconciles a stale intent status when the investor lands on their own LOI.
 *
 * Background: a Letter of Intent can exist while its allocation intent has
 * fallen back to `interest` (e.g. the investor re-expressed interest after the
 * LOI was created but before signing). The ledger should read `loi_requested`
 * in that case. That nudge used to run as a write inside the GET page render —
 * a state change with no CSRF / rate-limit guard, triggerable by a prefetch or
 * forced navigation.
 *
 * Instead, the page renders read-only and mounts this component only when the
 * mismatch is present. On mount it POSTs to the guarded
 * /api/intent/loi-request route (same-origin, rate-limited, session- and
 * ownership-checked) and refreshes once, so the corrected status renders. The
 * route is idempotent, so a redundant call is harmless. Renders nothing.
 */
export function LoiRequestSync({ loiId }: Props) {
  const router = useRouter();
  // Guard against React 18+ double-invocation of effects in dev StrictMode and
  // against re-firing after the post-refresh re-render.
  const firedRef = useRef(false);

  useEffect(() => {
    if (firedRef.current) return;
    firedRef.current = true;

    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/intent/loi-request', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ loiId }),
        });
        if (cancelled) return;
        const body = (await res.json().catch(() => null)) as
          | { ok?: boolean; changed?: boolean }
          | null;
        // Only refresh when the server actually moved the status forward, so a
        // no-op response doesn't trigger a needless re-render loop.
        if (res.ok && body?.ok && body.changed) {
          router.refresh();
        }
      } catch {
        // Best-effort reconciliation. If it fails the page is still correct and
        // read-only; the next visit retries.
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [loiId, router]);

  return null;
}
