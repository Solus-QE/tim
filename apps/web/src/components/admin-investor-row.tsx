'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Button } from './ui/button';

type Props = {
  id: string;
  displayName: string;
  email: string;
  accreditedStatus: string;
  createdAt: string;
};

/**
 * One row in the pending-investor queue. Parallel to AdminTraderRow.
 *
 * Approve flips the investor to `verified` and stamps a 90-day expiry.
 * Reject flips to `rejected`. Both are audit-logged server-side.
 */
export function AdminInvestorRow({
  id,
  displayName,
  email,
  accreditedStatus,
  createdAt,
}: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState<'approve' | 'reject' | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function decide(decision: 'approve' | 'reject') {
    if (busy) return;
    setBusy(decision);
    setError(null);
    try {
      const res = await fetch(`/api/admin/investor/${id}/${decision}`, { method: 'POST' });
      const body = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !body.ok) {
        setError(body.error ?? `Request failed (${res.status})`);
        setBusy(null);
        return;
      }
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error.');
      setBusy(null);
    }
  }

  return (
    <tr className="border-t border-ink/5">
      <td className="p-3">
        <div className="font-medium">{displayName}</div>
        <Link
          href={`/admin/investors/${id}` as `/admin/investors/${string}`}
          className="text-xs text-ink-subtle hover:text-accent-muted hover:underline"
        >
          View detail →
        </Link>
      </td>
      <td className="p-3 text-ink-muted text-xs">{email}</td>
      <td className="p-3 text-ink-muted text-xs uppercase tracking-wider">
        {accreditedStatus}
      </td>
      <td className="p-3 text-ink-subtle nums text-xs">{createdAt}</td>
      <td className="p-3 text-right">
        <div className="flex justify-end gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => decide('reject')}
            disabled={busy !== null}
          >
            {busy === 'reject' ? '…' : 'Reject'}
          </Button>
          <Button size="sm" onClick={() => decide('approve')} disabled={busy !== null}>
            {busy === 'approve' ? '…' : 'Approve'}
          </Button>
        </div>
        {error && <p className="text-xs text-danger mt-1">{error}</p>}
      </td>
    </tr>
  );
}
