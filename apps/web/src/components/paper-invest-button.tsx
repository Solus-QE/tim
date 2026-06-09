'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Button } from './ui/button';
import { Input } from './ui/input';

type Props = {
  traderSlug: string;
  traderName: string;
  isSignedIn: boolean;
  /** True when the signed-in user already runs a paper mirror of this trader. */
  alreadyInvested: boolean;
};

/**
 * "Mirror in paper" CTA on the trader profile. PAPER SIMULATION, opens a
 * fake-money mirror account that receives proportionally-scaled copies of the
 * trader's paper-desk fills going forward. Distinct from the historical-replay
 * mirror (/dashboard/mirror): this one tracks the trader's *live* paper orders.
 * No accreditation gate, no real money is ever involved.
 */
export function PaperInvestButton({ traderSlug, traderName, isSignedIn, alreadyInvested }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState('25000');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const paperHref = `/dashboard/paper/${traderSlug}` as `/dashboard/paper/${string}`;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    const amt = Math.round(Number(amount));
    if (!Number.isFinite(amt) || amt < 1000) {
      setError('Enter at least $1,000 (paper).');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/paper/invest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ traderSlug, amountUsd: amt }),
      });
      const body = (await res.json()) as { ok?: boolean; error?: string; redirect?: string };
      if (!res.ok || !body.ok) {
        setError(body.error ?? `Request failed (${res.status})`);
        setSubmitting(false);
        return;
      }
      router.push((body.redirect ?? paperHref) as `/dashboard/paper/${string}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error.');
      setSubmitting(false);
    }
  }

  return (
    <div className="rounded-xl border border-line bg-canvas-card p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center rounded-full border border-warn/40 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-warn">
              Paper
            </span>
            <p className="font-medium text-ink">Mirror {traderName} in a paper account</p>
          </div>
          <p className="text-sm text-ink-muted mt-1">
            A fake-money simulation: your paper account receives proportionally-scaled copies of{' '}
            {traderName}&apos;s paper-desk orders going forward. No real money, illustrates the
            post-license mechanic only.
          </p>
        </div>
        <div className="shrink-0">
          {!isSignedIn ? (
            <Button asChild size="sm" variant="outline">
              <Link href="/sign-in">Sign in</Link>
            </Button>
          ) : alreadyInvested ? (
            <Button asChild size="sm">
              <Link href={paperHref}>Open paper account →</Link>
            </Button>
          ) : (
            <Button size="sm" variant={open ? 'outline' : 'primary'} onClick={() => setOpen((v) => !v)}>
              {open ? 'Cancel' : 'Mirror in paper'}
            </Button>
          )}
        </div>
      </div>
      {open && isSignedIn && !alreadyInvested && (
        <form onSubmit={onSubmit} className="mt-4 space-y-3">
          <div>
            <label className="block text-xs uppercase tracking-wider text-ink-subtle mb-1">
              Paper allocation (USD)
            </label>
            <Input
              type="number"
              min={1000}
              max={100_000_000}
              step={1000}
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              disabled={submitting}
              className="nums"
            />
            <p className="text-xs text-ink-subtle mt-1">
              $1,000 minimum. Sets your mirror ratio against the trader&apos;s $100K paper desk.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Button type="submit" size="sm" disabled={submitting || !amount}>
              {submitting ? 'Opening…' : 'Open paper account'}
            </Button>
            {error && <span className="text-sm text-danger">{error}</span>}
          </div>
        </form>
      )}
      {!open && error && <p className="mt-3 text-sm text-danger">{error}</p>}
    </div>
  );
}
