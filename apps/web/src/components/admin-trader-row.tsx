'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Button } from './ui/button';
import { fmtPct, fmtPctUnsigned, fmtRatio, shortHash } from '@/lib/utils';

type Props = {
  id: string;
  displayName: string;
  slug: string;
  email: string;
  totalReturn: number | null;
  sharpe: number | null;
  maxDrawdown: number | null;
  tradeCount: number;
  rootHash: string | null;
};

export function AdminTraderRow({
  id,
  displayName,
  slug,
  email,
  totalReturn,
  sharpe,
  maxDrawdown,
  tradeCount,
  rootHash,
}: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState<'approve' | 'reject' | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function decide(decision: 'approve' | 'reject') {
    if (busy) return;
    setBusy(decision);
    setError(null);
    try {
      const res = await fetch(`/api/admin/trader/${id}/${decision}`, { method: 'POST' });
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
          href={`/t/${slug}`}
          className="text-xs text-ink-subtle hover:text-accent-muted hover:underline"
        >
          /t/{slug}
        </Link>
      </td>
      <td className="p-3 text-ink-muted text-xs">{email}</td>
      <td
        className={
          'p-3 text-right nums font-semibold ' +
          ((totalReturn ?? 0) >= 0 ? 'text-success' : 'text-danger')
        }
      >
        {fmtPct(totalReturn)}
      </td>
      <td className="p-3 text-right nums">{fmtRatio(sharpe)}</td>
      <td className="p-3 text-right nums text-danger">{fmtPctUnsigned(maxDrawdown, 1)}</td>
      <td className="p-3 text-right nums text-ink-subtle">{tradeCount.toLocaleString()}</td>
      <td className="p-3 nums text-xs text-ink-subtle">
        {rootHash ? shortHash(rootHash, 8, 6) : '-'}
      </td>
      <td className="p-3">
        <Link
          href={`/admin/traders/${id}` as `/admin/traders/${string}`}
          className="text-xs text-accent-muted hover:underline"
        >
          View →
        </Link>
      </td>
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
