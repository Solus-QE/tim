'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { fmtUsd } from '@/lib/utils';

type Side = 'buy' | 'sell';

type LastFill = {
  symbol: string;
  side: Side;
  qty: number;
  price: number;
  mirrorCount: number;
  source: 'mock' | 'paper';
};

/**
 * The trader's paper-desk order ticket. PAPER ONLY — posts to /api/paper/order,
 * which fills against a simulated mark in the engine and scales the fill into
 * every active investor mirror account. The desk is created lazily on the first
 * order, so a trader with no desk yet just places one to open it.
 *
 * Quantities are whole/fractional shares; the engine prices the fill (no
 * client-supplied price — that would defeat the simulation's determinism).
 */
export function PaperOrderForm() {
  const router = useRouter();
  const [symbol, setSymbol] = useState('AAPL');
  const [side, setSide] = useState<Side>('buy');
  const [qty, setQty] = useState('100');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [last, setLast] = useState<LastFill | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    const qtyNum = Number(qty);
    if (!Number.isFinite(qtyNum) || qtyNum <= 0) {
      setError('Enter a positive quantity.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/paper/order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ symbol, side, qty: qtyNum }),
      });
      const body = (await res.json()) as {
        ok?: boolean;
        error?: string;
        source?: 'mock' | 'paper';
        fill?: { symbol: string; side: Side; qty: string; price: string; realizedPnlUsd: string };
        mirrorCount?: number;
      };
      if (!res.ok || !body.ok || !body.fill) {
        setError(body.error ?? `Order failed (${res.status})`);
        setSubmitting(false);
        return;
      }
      setLast({
        symbol: body.fill.symbol,
        side: body.fill.side,
        qty: Number(body.fill.qty),
        price: Number(body.fill.price),
        mirrorCount: body.mirrorCount ?? 0,
        source: body.source ?? 'mock',
      });
      setSubmitting(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error.');
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
        <div>
          <label className="block text-xs uppercase tracking-wider text-ink-subtle mb-1">
            Symbol
          </label>
          <Input
            value={symbol}
            onChange={(e) => setSymbol(e.target.value.toUpperCase())}
            maxLength={12}
            required
            disabled={submitting}
            className="nums uppercase"
            placeholder="AAPL"
          />
        </div>
        <div>
          <label className="block text-xs uppercase tracking-wider text-ink-subtle mb-1">
            Side
          </label>
          <div className="inline-flex rounded-none border border-line p-0.5">
            <button
              type="button"
              onClick={() => setSide('buy')}
              disabled={submitting}
              className={
                'px-4 h-8 rounded text-sm font-medium transition-colors ' +
                (side === 'buy'
                  ? 'bg-success/15 text-success'
                  : 'text-ink-muted hover:text-ink')
              }
            >
              Buy
            </button>
            <button
              type="button"
              onClick={() => setSide('sell')}
              disabled={submitting}
              className={
                'px-4 h-8 rounded text-sm font-medium transition-colors ' +
                (side === 'sell'
                  ? 'bg-danger/15 text-danger'
                  : 'text-ink-muted hover:text-ink')
              }
            >
              Sell
            </button>
          </div>
        </div>
      </div>
      <div>
        <label className="block text-xs uppercase tracking-wider text-ink-subtle mb-1">
          Quantity
        </label>
        <Input
          type="number"
          min={0}
          step="any"
          required
          value={qty}
          onChange={(e) => setQty(e.target.value)}
          disabled={submitting}
          className="nums"
        />
        <p className="text-xs text-ink-subtle mt-1">
          Sells close your open position FIFO — you can only sell what the desk holds.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="sm" disabled={submitting || !symbol || !qty}>
          {submitting ? 'Placing…' : `Place ${side} order`}
        </Button>
        {error && <span className="text-sm text-danger">{error}</span>}
        {!error && last && (
          <span className="text-sm text-ink-muted">
            Filled {last.qty.toLocaleString(undefined, { maximumFractionDigits: 4 })}{' '}
            {last.symbol} @ {fmtUsd(last.price, 2)}
            {last.source === 'paper' ? ' (Alpaca paper)' : ' (simulated)'}
            {last.mirrorCount > 0
              ? ` · mirrored to ${last.mirrorCount} account${last.mirrorCount === 1 ? '' : 's'}`
              : ''}
          </span>
        )}
      </div>
    </form>
  );
}
