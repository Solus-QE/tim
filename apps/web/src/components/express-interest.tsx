'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { fmtUsd } from '@/lib/utils';

type IntentStatus =
  | 'interest'
  | 'loi_requested'
  | 'loi_signed'
  | 'withdrawn'
  | 'active'
  | 'closed';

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
  /** Status of the existing intent. Drives the CTAs. */
  existingStatus?: IntentStatus | null;
  /** Existing LOI id (if any), used to deep-link to the signing/view page. */
  existingLoiId?: string | null;
};

/**
 * Express-interest CTA shown on trader profile pages.
 *
 * State machine (visible buttons in parens):
 *   not signed in                    → Sign-in prompt
 *   signed in, not investor          → Onboarding prompt
 *   no intent yet                    → (Express interest)
 *   intent=interest                  → (Update amount) + (Request LOI) + (Subscribe →)
 *   intent=loi_requested             → (Update amount) + (Sign LOI →) + (Subscribe →)
 *   intent=loi_signed                → (Update amount) + (View signed LOI) + (Subscribe →)
 *   intent=active                    → (Open mirror →)
 *
 * Non-binding throughout. Copy keeps it honest.
 */
export function ExpressInterest({
  traderSlug,
  traderName,
  isSignedIn,
  canExpress,
  existingAmount,
  existingNotes,
  existingStatus,
  existingLoiId,
}: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState<string>(
    existingAmount ? String(existingAmount) : '50000',
  );
  const [notes, setNotes] = useState(existingNotes ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [activating, setActivating] = useState(false);
  const [requestingLoi, setRequestingLoi] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);
  const [confirmingWithdraw, setConfirmingWithdraw] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedAmount, setSavedAmount] = useState<number | null>(existingAmount ?? null);
  const [loiId, setLoiId] = useState<string | null>(existingLoiId ?? null);
  const [localStatus, setLocalStatus] = useState<IntentStatus | null>(existingStatus ?? null);

  const isActive = localStatus === 'active';
  const loiSigned = localStatus === 'loi_signed';
  const loiPending = localStatus === 'loi_requested';
  // A withdrawn (or closed) intent is dormant: the row still exists, and we
  // keep the old amount as a form prefill, but the UI must read as "no
  // current interest" - otherwise a reload after withdrawing shows the stale
  // "Your interest is on file" panel with action buttons.
  const dormant = localStatus === 'withdrawn' || localStatus === 'closed';
  const onFile = savedAmount != null && !dormant;

  // Keep local state in sync with server-passed props when the trader changes.
  useEffect(() => {
    setSavedAmount(existingAmount ?? null);
    setLoiId(existingLoiId ?? null);
    setLocalStatus(existingStatus ?? null);
  }, [existingAmount, existingLoiId, existingStatus, traderSlug]);

  if (!isSignedIn) {
    return (
      <div className="rounded-xl border border-line bg-canvas-card p-5 text-sm shadow-soft">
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
      <div className="rounded-xl border border-line bg-canvas-card p-5 text-sm shadow-soft">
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
      // The API only sets status to 'interest' if it was lower; it never
      // downgrades 'loi_signed' or 'active'. Keep our local copy honest by
      // refreshing from server. From a dormant (withdrawn/closed) or empty
      // state the new status is 'interest'; reflect that immediately so the
      // panel flips without waiting for the refresh.
      if (localStatus === null || dormant) setLocalStatus('interest');
      setOpen(false);
      setSubmitting(false);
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

  async function withdraw() {
    if (withdrawing) return;
    setWithdrawing(true);
    setError(null);
    try {
      const res = await fetch('/api/intent/withdraw', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ traderSlug }),
      });
      const body = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !body.ok) {
        setError(body.error ?? `Request failed (${res.status})`);
        setWithdrawing(false);
        return;
      }
      setSavedAmount(null);
      setLocalStatus('withdrawn');
      setConfirmingWithdraw(false);
      setWithdrawing(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error.');
      setWithdrawing(false);
    }
  }

  async function requestLoi() {
    if (requestingLoi) return;
    setRequestingLoi(true);
    setError(null);
    try {
      const res = await fetch('/api/intent/loi', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ traderSlug }),
      });
      const body = (await res.json()) as {
        ok?: boolean;
        error?: string;
        loiId?: string;
        redirect?: string;
      };
      if (!res.ok || !body.ok) {
        setError(body.error ?? `Request failed (${res.status})`);
        setRequestingLoi(false);
        return;
      }
      if (body.loiId) {
        setLoiId(body.loiId);
        setLocalStatus('loi_requested');
        router.push(`/loi/${body.loiId}` as `/loi/${string}`);
      } else {
        router.refresh();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error.');
      setRequestingLoi(false);
    }
  }

  let headlineLabel = 'Express interest';
  let headlineBody = `Tell us how much you'd consider allocating to ${traderName} when live. Non-binding, no money moves now.`;
  if (isActive) {
    headlineLabel = 'Simulated mirror subscription';
    headlineBody = `Simulating ${fmtUsd(savedAmount ?? 0)} mirrored against ${traderName}'s verified history. The simulated ledger and equity curve are in your mirror dashboard. No money moves pre-license.`;
  } else if (loiSigned) {
    headlineLabel = 'Letter of Intent signed';
    headlineBody = `You signed an LOI for ${fmtUsd(savedAmount ?? 0)} with ${traderName}. Strongest pre-license signal of demand. Subscribe to activate the mirror simulation.`;
  } else if (loiPending) {
    headlineLabel = 'Letter of Intent ready to sign';
    headlineBody = `An LOI for ${fmtUsd(savedAmount ?? 0)} with ${traderName} is waiting for your signature. Non-binding.`;
  } else if (onFile && savedAmount) {
    headlineLabel = 'Your interest is on file';
    headlineBody = `You've expressed interest of ${fmtUsd(savedAmount)} in ${traderName}. Non-binding. Request a Letter of Intent to formalize, or subscribe to mirror.`;
  } else if (dormant) {
    headlineBody = `You withdrew your earlier interest. Express a new amount any time; non-binding, no money moves now.`;
  }

  return (
    <div className="rounded-xl border border-line bg-canvas-card p-5 shadow-soft">
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1">
          <p className="font-medium text-ink">{headlineLabel}</p>
          <p className="text-sm text-ink-muted mt-1">{headlineBody}</p>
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
                variant={onFile ? 'outline' : 'primary'}
              >
                {open ? 'Cancel' : onFile ? 'Update amount' : 'Express interest'}
              </Button>
              {onFile && !open && (
                <>
                  {loiSigned && loiId ? (
                    <Button asChild size="sm" variant="outline">
                      <Link href={`/loi/${loiId}` as `/loi/${string}`}>View signed LOI</Link>
                    </Button>
                  ) : loiPending && loiId ? (
                    <Button asChild size="sm">
                      <Link href={`/loi/${loiId}` as `/loi/${string}`}>Sign LOI →</Link>
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={requestLoi}
                      disabled={requestingLoi}
                    >
                      {requestingLoi ? 'Requesting…' : 'Request LOI'}
                    </Button>
                  )}
                  <Button size="sm" onClick={activate} disabled={activating}>
                    {activating ? 'Activating…' : 'Subscribe →'}
                  </Button>
                  {!confirmingWithdraw ? (
                    <button
                      type="button"
                      onClick={() => setConfirmingWithdraw(true)}
                      className="text-xs text-ink-subtle hover:text-danger underline underline-offset-4 decoration-line transition-colors mt-1"
                    >
                      Withdraw interest
                    </button>
                  ) : (
                    <div className="flex items-center gap-2 text-xs">
                      <span className="text-ink-muted">Withdraw?</span>
                      <button
                        type="button"
                        onClick={withdraw}
                        disabled={withdrawing}
                        className="text-danger hover:underline disabled:opacity-50"
                      >
                        {withdrawing ? '…' : 'Yes'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmingWithdraw(false)}
                        className="text-ink-subtle hover:text-ink"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </>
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
              className="flex min-h-[5rem] w-full rounded-xl border border-line-strong bg-canvas-alt px-3.5 py-2.5 text-sm outline-none transition-colors focus-visible:border-brand focus-visible:ring-4 focus-visible:ring-brand/15"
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
      {!open && error && (
        <p className="mt-3 text-sm text-danger">{error}</p>
      )}
    </div>
  );
}
