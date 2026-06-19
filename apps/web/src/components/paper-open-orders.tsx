'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { fmtUsd } from '@/lib/utils';

export type OpenOrder = {
  id: string;
  symbol: string;
  side: 'buy' | 'sell';
  qty: number;
  limitPrice: number | null;
  createdAt: string;
};

/**
 * Resting (pending) limit orders on the trader's desk, with a per-row cancel.
 * Cancel posts to /api/paper/order/cancel, which is status-guarded so a cancel
 * racing the sweep resolves to exactly one outcome. PAPER ONLY.
 */
export function PaperOpenOrders({ orders }: { orders: OpenOrder[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (orders.length === 0) {
    return <p className="text-sm text-ink-muted">No resting limit orders.</p>;
  }

  async function cancel(id: string) {
    if (busy) return;
    setBusy(id);
    setError(null);
    try {
      const res = await fetch('/api/paper/order/cancel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId: id }),
      });
      const body = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !body.ok) {
        setError(body.error ?? 'Cancel failed.');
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
    <div className="space-y-2">
      <div className="overflow-hidden rounded-xl border border-line shadow-soft">
        <table className="w-full text-sm">
          <thead className="bg-canvas-alt text-xs uppercase tracking-wider text-ink-subtle">
            <tr>
              <th className="text-left p-3">Placed</th>
              <th className="text-left p-3">Symbol</th>
              <th className="text-left p-3">Side</th>
              <th className="text-right p-3">Qty</th>
              <th className="text-right p-3">Limit</th>
              <th className="p-3" />
            </tr>
          </thead>
          <tbody className="nums">
            {orders.map((o) => (
              <tr key={o.id} className="border-t border-ink/5">
                <td className="p-3 text-xs text-ink-subtle">
                  {new Date(o.createdAt).toISOString().slice(0, 16).replace('T', ' ')}
                </td>
                <td className="p-3 font-medium">{o.symbol}</td>
                <td className={'p-3 text-xs ' + (o.side === 'buy' ? 'text-success' : 'text-danger')}>
                  {o.side.toUpperCase()}
                </td>
                <td className="p-3 text-right">
                  {o.qty.toLocaleString(undefined, { maximumFractionDigits: 4 })}
                </td>
                <td className="p-3 text-right">{o.limitPrice != null ? fmtUsd(o.limitPrice, 2) : '-'}</td>
                <td className="p-3 text-right">
                  <button
                    type="button"
                    onClick={() => cancel(o.id)}
                    disabled={busy === o.id}
                    className="text-xs text-danger hover:underline disabled:opacity-50"
                  >
                    {busy === o.id ? 'Canceling…' : 'Cancel'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {error && <p className="text-sm text-danger">{error}</p>}
    </div>
  );
}
