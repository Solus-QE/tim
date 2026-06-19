'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { fmtUsd } from '@/lib/utils';

type Side = 'buy' | 'sell';
type OrderType = 'market' | 'limit';

type Notice =
  | { kind: 'filled'; symbol: string; side: Side; qty: number; price: number; mirrorCount: number; source: 'mock' | 'alpaca' }
  | { kind: 'pending'; symbol: string; side: Side; qty: number; limitPrice: number };

/**
 * The trader's paper-desk order ticket. PAPER ONLY, posts to /api/paper/order.
 * A market order fills now at the live Alpaca quote (mock by default) plus
 * randomized slippage and scales into every active investor mirror; a limit
 * order rests until the sweep fills it. The desk is created lazily on the first
 * order. No client-supplied fill price - the engine prices market fills.
 */
export function PaperOrderForm() {
  const router = useRouter();
  const [symbol, setSymbol] = useState('AAPL');
  const [side, setSide] = useState<Side>('buy');
  const [orderType, setOrderType] = useState<OrderType>('market');
  const [qty, setQty] = useState('100');
  const [limitPrice, setLimitPrice] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    const qtyNum = Number(qty);
    if (!Number.isFinite(qtyNum) || qtyNum <= 0) {
      setError('Enter a positive quantity.');
      return;
    }
    let limitNum: number | undefined;
    if (orderType === 'limit') {
      limitNum = Number(limitPrice);
      if (!Number.isFinite(limitNum) || limitNum <= 0) {
        setError('Enter a positive limit price.');
        return;
      }
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/paper/order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          symbol,
          side,
          type: orderType,
          qty: qtyNum,
          ...(limitNum !== undefined ? { limitPrice: limitNum } : {}),
        }),
      });
      const body = (await res.json()) as {
        ok?: boolean;
        error?: string;
        status?: 'filled' | 'pending';
        source?: 'mock' | 'alpaca';
        fill?: { symbol: string; side: Side; qty: string; price: string; realizedPnlUsd: string };
        order?: { symbol: string; side: Side; qty: number; limitPrice?: number };
        mirrorCount?: number;
      };
      if (!res.ok || !body.ok) {
        setError(body.error ?? `Order failed (${res.status})`);
        setSubmitting(false);
        return;
      }
      if (body.status === 'pending' && body.order) {
        setNotice({
          kind: 'pending',
          symbol: body.order.symbol,
          side: body.order.side,
          qty: body.order.qty,
          limitPrice: body.order.limitPrice ?? Number(limitPrice),
        });
      } else if (body.fill) {
        setNotice({
          kind: 'filled',
          symbol: body.fill.symbol,
          side: body.fill.side,
          qty: Number(body.fill.qty),
          price: Number(body.fill.price),
          mirrorCount: body.mirrorCount ?? 0,
          source: body.source ?? 'mock',
        });
      }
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
          <div className="inline-flex rounded-xl border border-line p-0.5">
            <button
              type="button"
              onClick={() => setSide('buy')}
              disabled={submitting}
              className={
                'px-4 h-8 rounded text-sm font-medium transition-colors ' +
                (side === 'buy' ? 'bg-success/15 text-success' : 'text-ink-muted hover:text-ink')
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
                (side === 'sell' ? 'bg-danger/15 text-danger' : 'text-ink-muted hover:text-ink')
              }
            >
              Sell
            </button>
          </div>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="block text-xs uppercase tracking-wider text-ink-subtle mb-1">
            Order type
          </label>
          <div className="inline-flex rounded-xl border border-line p-0.5">
            <button
              type="button"
              onClick={() => setOrderType('market')}
              disabled={submitting}
              className={
                'px-4 h-8 rounded text-sm font-medium transition-colors ' +
                (orderType === 'market' ? 'bg-ink/10 text-ink' : 'text-ink-muted hover:text-ink')
              }
            >
              Market
            </button>
            <button
              type="button"
              onClick={() => setOrderType('limit')}
              disabled={submitting}
              className={
                'px-4 h-8 rounded text-sm font-medium transition-colors ' +
                (orderType === 'limit' ? 'bg-ink/10 text-ink' : 'text-ink-muted hover:text-ink')
              }
            >
              Limit
            </button>
          </div>
        </div>
        {orderType === 'limit' && (
          <div>
            <label className="block text-xs uppercase tracking-wider text-ink-subtle mb-1">
              Limit price
            </label>
            <Input
              type="number"
              min={0}
              step="any"
              required
              value={limitPrice}
              onChange={(e) => setLimitPrice(e.target.value)}
              disabled={submitting}
              className="nums"
              placeholder="200.00"
            />
          </div>
        )}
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
          {orderType === 'market'
            ? 'Market orders fill now at the live quote plus a little slippage, during market hours.'
            : 'Limit orders rest until the market crosses your price, then fill on the next sweep.'}{' '}
          Sells close your open position FIFO - you can only sell what the desk holds.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="sm" disabled={submitting || !symbol || !qty}>
          {submitting ? 'Placing…' : `Place ${orderType} ${side} order`}
        </Button>
        {error && <span className="text-sm text-danger">{error}</span>}
        {!error && notice?.kind === 'filled' && (
          <span className="text-sm text-ink-muted">
            Filled {notice.qty.toLocaleString(undefined, { maximumFractionDigits: 4 })}{' '}
            {notice.symbol} @ {fmtUsd(notice.price, 2)}
            {notice.source === 'alpaca' ? ' (Alpaca data)' : ' (simulated quote)'}
            {notice.mirrorCount > 0
              ? ` · mirrored to ${notice.mirrorCount} account${notice.mirrorCount === 1 ? '' : 's'}`
              : ''}
          </span>
        )}
        {!error && notice?.kind === 'pending' && (
          <span className="text-sm text-ink-muted">
            Limit order resting: {notice.side} {notice.qty.toLocaleString(undefined, { maximumFractionDigits: 4 })}{' '}
            {notice.symbol} @ {fmtUsd(notice.limitPrice, 2)}. Fills on the next sweep when the market
            crosses.
          </span>
        )}
      </div>
    </form>
  );
}
