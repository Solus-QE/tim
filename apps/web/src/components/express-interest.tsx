'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { fmtUsd } from '@/lib/utils';

type Props = {
  traderSlug: string;
  traderName: string;
  /** True when there's a signed-in user (any role). */
  isSignedIn: boolean;
  /** True only when the signed-in user has an investor profile + at least pending accredited status. */
  canExpress: boolean;
  /** Existing intent, if any, prefills the form. */
  existingAmount?: number | null;
  existingNotes?: string | null;
  /** Status of the existing intent. Drives the Subscribe CTA. */
  existingStatus?:
    | 'interest'
    | 'loi_requested'
    | 'loi_signed'
    | 'withdrawn'
    | 'active'
    | 'closed'
    | null;
};

/**
 * Express-interest CTA shown on trader profile pages.
 *
 * Three visible states:
 *   - Not signed in → "Sign in to express interest" link
 *   - Signed in but not investor / not accredited → guidance + link to onboarding
 *   - Investor ready → expandable form
 *
 * Non-binding throughout. Copy makes that explicit.
 */
export function ExpressInterest({
  traderSlug,
  traderName,
  isSignedIn,
  canExpress,
  existingAmount,
  existingNotes,
  existingStatus,
}: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState<string>(
    existingAmount ? String(existingAmount) : '50000',
  );
  const [notes, setNotes] = useState(existingNotes ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [activating, setActivating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedAmount, setSavedAmount] = useState<number | null>(existingAmount ?? null);
  const isActive = existingStatus === 'active';

  // Keep local state in sync with server-passed props when the trader changes.
  useEffect(() => {
    setSavedAmount(existingAmount ?? null);
  }, [existingAmount, traderSlug]);

  if (!isSignedIn) {
    return (
      <div className="rounded-lg border border-ink/10 bg-canvas-alt p-4 text-sm">
        <p className="font-medium text-ink">Interested in this trader?</p>
        <p className="text-ink-muted mt-1">
          Sign in to express non-binding interest. We&apos;ll notify you when allocations are
          legally open.
        </p>
        <div className="mt-3 flex gap-2">
          <Button asChild size="sm">
            <Link href="/sign-in">Sign in to express interest</Link>
          </Button>
        </div>
      </div>
    );
  }

  if (!canExpress) {
    return (
      <div className="rounded-lg border border-ink/10 bg-canvas-alt p-4 text-sm">
        <p className="font-medium text-ink">Almost there</p>
        <p className="text-ink-muted mt-1">
          To express interest in a trader, complete your investor profile and confirm your
          accredited status.
        </p>
        <div className="mt-3 flex gap-2">
          <Button asChild size="sm">
            <Link href="/dashboard/investor/onboarding">Set up investor profile</Link>
          </Button>
        </div>
      </div>
    );
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/intent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          traderSlug,
          amountUsd: Number(amount),
          notes: notes || undefined,
        }),
      });
      const body = (await res.json()) as { ok?: boolean; error?: string; redirect?: string };
      if (!res.ok || !body.ok) {
        setError(body.error ?? `Request failed (${res.status})`);
        setSubmitting(false);
        return;
      }
      setSavedAmount(Number(amount));
      setOpen(false);
      setSubmitting(false);
      // Refresh the page so aggregate counts on the profile update.
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error.');
      setSubmitting(false);
    }
  }

  async function activate() {
    if (activating || !savedAmount) return;
    setActivating(true);
    setError(null);
    try {
      const res = await fetch('/api/intent/activate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ traderSlug }),
      });
      const body = (await res.json()) as { ok?: boolean; error?: string; redirect?: string };
      if (!res.ok || !body.ok) {
        setError(body.error ?? `Request failed (${res.status})`);
        setActivating(false);
        return;
      }
      if (body.redirect) {
        router.push(body.redirect as `/dashboard/mirror/${string}`);
      } else {
        router.refresh();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error.');
      setActivating(false);
    }
  }

  return (
    <div className="rounded-lg border border-ink/10 bg-canvas p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1">
          <p className="font-medium text-ink">
            {isActive
              ? 'Active mirror subscription'
              : savedAmount
                ? 'Your interest is on file'
                : 'Express interest'}
          </p>
          <p className="text-sm text-ink-muted mt-1">
            {isActive
              ? `Mirroring ${fmtUsd(savedAmount ?? 0)} against ${traderName}. See the live ledger and equity curve in your mirror dashboard.`
              : savedAmount
                ? `You've expressed interest of ${fmtUsd(savedAmount)} in ${traderName}. Non-binding. Subscribe to activate the mirror simulation.`
                : `Tell us how much you'd consider allocating to ${traderName} when live. Non-binding — no money moves now.`}
          </p>
        </div>
        <div className="flex flex-col items-end gap-2 shrink-0">
          {isActive ? (
            <Button asChild size="sm">
              <Link href={`/dashboard/mirror/${traderSlug}` as `/dashboard/mirror/${string}`}>
                Open mirror →
              </Link>
            </Button>
          ) : (
            <>
              <Button
                size="sm"
                onClick={() => setOpen((v) => !v)}
                variant={savedAmount ? 'outline' : 'primary'}
              >
                {open ? 'Cancel' : savedAmount ? 'Update amount' : 'Express interest'}
              </Button>
              {savedAmount && !open && (
                <Button size="sm" onClick={activate} disabled={activating}>
                  {activating ? 'Activating…' : 'Subscribe →'}
                </Button>
              )}
            </>
          )}
        </div>
      </div>
      {open && (
        <form onSubmit={onSubmit} className="mt-4 space-y-3">
          <div>
            <label className="block text-xs uppercase tracking-wider text-ink-subtle mb-1">
              Amount (USD)
            </label>
            <Input
              type="number"
              min={10_000}
              max={100_000_000}
              step={5000}
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              disabled={submitting}
              className="nums"
            />
            <p className="text-xs text-ink-subtle mt-1">$10K minimum.</p>
          </div>
          <div>
            <label className="block text-xs uppercase tracking-wider text-ink-subtle mb-1">
              Notes (optional)
            </label>
            <textarea
              className="flex w-full rounded-md border border-ink/15 bg-canvas px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1 min-h-[5rem]"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={2000}
              disabled={submitting}
              placeholder="Any allocation timing, risk tolerance, or questions for the trader."
            />
          </div>
          <div className="flex items-center gap-3">
            <Button type="submit" size="sm" disabled={submitting || !amount}>
              {submitting ? 'Saving…' : 'Save'}
            </Button>
            {error && <span className="text-sm text-danger">{error}</span>}
          </div>
        </form>
      )}
    </div>
  );
}
