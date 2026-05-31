'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

/**
 * Trader-side switch to opt in/out of adversarial resilience testing.
 * Optimistic flip with rollback on error (mirrors `watch-button`). "Enabled"
 * (switch on) means viewers can run the resilience disclosure; "opted out"
 * (switch off) suppresses it everywhere.
 */
export function ResilienceOptOutToggle({ initialOptOut }: { initialOptOut: boolean }) {
  const router = useRouter();
  const [optOut, setOptOut] = useState(initialOptOut);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle() {
    if (busy) return;
    const next = !optOut;
    setOptOut(next);
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/trader/resilience-opt-out', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ optOut: next }),
      });
      const body = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !body.ok) {
        setOptOut(!next); // roll back
        setError(body.error ?? `Request failed (${res.status})`);
      } else {
        router.refresh();
      }
    } catch (err) {
      setOptOut(!next);
      setError(err instanceof Error ? err.message : 'Network error.');
    } finally {
      setBusy(false);
    }
  }

  const enabled = !optOut;
  return (
    <div className="flex items-start justify-between gap-3 border-t border-ink/5 pt-3">
      <div className="min-w-0">
        <p className="text-xs font-medium text-ink">Adversarial resilience testing</p>
        <p className="text-[11px] text-ink-subtle mt-0.5 leading-relaxed">
          {enabled
            ? 'Enabled — viewers can run a resilience test against your strategy.'
            : 'Opted out — the resilience disclosure is hidden on your profile.'}
        </p>
        {error && <p className="text-[10px] text-danger mt-1">{error}</p>}
      </div>
      <button
        type="button"
        onClick={toggle}
        disabled={busy}
        role="switch"
        aria-checked={enabled}
        aria-label="Adversarial resilience testing"
        className={
          'shrink-0 inline-flex h-6 w-11 items-center rounded-full transition-colors disabled:opacity-50 ' +
          (enabled ? 'bg-ink' : 'bg-line')
        }
      >
        <span
          className={
            'inline-block h-5 w-5 transform rounded-full bg-canvas transition-transform ' +
            (enabled ? 'translate-x-[1.375rem]' : 'translate-x-0.5')
          }
        />
      </button>
    </div>
  );
}
