'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from './ui/button';

/**
 * Trader-side "Submit for verification" action. Shown on the dashboard
 * while the profile is draft or rejected; moves it into the admin
 * PENDING queue (pending_verification).
 */
export function SubmitReviewButton({ status }: { status: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/trader/submit-review', { method: 'POST' });
      const body = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !body.ok) {
        setError(body.error ?? `Request failed (${res.status})`);
        setBusy(false);
        return;
      }
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error.');
      setBusy(false);
    }
  }

  return (
    <div className="rounded-xl border border-line bg-canvas-alt p-3 text-xs space-y-2">
      <p className="text-ink-muted">
        {status === 'rejected'
          ? 'Your profile was rejected. Update it and resubmit for review.'
          : 'Your profile is a draft. Submit it for verification to be reviewed for the marketplace.'}
      </p>
      <Button size="sm" onClick={submit} disabled={busy}>
        {busy ? 'Submitting…' : 'Submit for verification'}
      </Button>
      {error && <p className="text-danger">{error}</p>}
    </div>
  );
}
