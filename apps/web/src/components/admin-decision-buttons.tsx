'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from './ui/button';

/**
 * Approve / reject actions for the admin trader DETAIL page. The queue rows
 * (AdminTraderRow) carry their own copy of these buttons; this standalone
 * version exists so a trader can be decided from the detail view regardless
 * of which table section it appears in. Buttons for the current status are
 * disabled so a decision is always a real transition (and a real audit row).
 */
export function AdminDecisionButtons({
  traderId,
  status,
}: {
  traderId: string;
  status: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<'approve' | 'reject' | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function decide(decision: 'approve' | 'reject') {
    if (busy) return;
    setBusy(decision);
    setError(null);
    try {
      const res = await fetch(`/api/admin/trader/${traderId}/${decision}`, { method: 'POST' });
      const body = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !body.ok) {
        setError(body.error ?? `Request failed (${res.status})`);
        setBusy(null);
        return;
      }
      setBusy(null);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error.');
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex gap-2">
        <Button
          size="sm"
          variant="outline"
          onClick={() => decide('reject')}
          disabled={busy !== null || status === 'rejected'}
        >
          {busy === 'reject' ? '…' : 'Reject'}
        </Button>
        <Button
          size="sm"
          onClick={() => decide('approve')}
          disabled={busy !== null || status === 'verified'}
        >
          {busy === 'approve' ? '…' : 'Approve'}
        </Button>
      </div>
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
}
