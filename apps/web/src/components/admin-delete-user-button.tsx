'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from './ui/button';
import { Input } from './ui/input';

type Props = {
  userId: string;
  email: string;
  /** "trader" or "investor" — controls the post-delete redirect destination. */
  reason: 'trader' | 'investor';
};

/**
 * Two-step destructive confirmation before calling the DELETE API.
 *
 * The user must type the target email exactly. This isn't crypto — it's a
 * speed bump that prevents an admin from misclicking a delete on the
 * wrong row. The server enforces the real safety guards (self-delete,
 * ADMIN_EMAIL, last-admin).
 *
 * On success we navigate back to the admin queue and ask Next.js to
 * re-fetch server data so the deleted row vanishes from the list.
 */
export function AdminDeleteUserButton({ userId, email, reason }: Props) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canDelete = typed.trim().toLowerCase() === email.toLowerCase() && !busy;

  async function onDelete() {
    if (!canDelete) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/users/${userId}`, {
        method: 'DELETE',
      });
      const body = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !body.ok) {
        setError(body.error ?? `Request failed (${res.status})`);
        setBusy(false);
        return;
      }
      const back = reason === 'trader' ? '/admin/traders' : '/admin/investors';
      router.push(back as '/admin/traders' | '/admin/investors');
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error.');
      setBusy(false);
    }
  }

  if (!confirming) {
    return (
      <div className="flex flex-col items-end gap-1">
        <Button
          variant="outline"
          size="sm"
          onClick={() => setConfirming(true)}
          className="text-danger hover:text-danger"
        >
          Delete account
        </Button>
        <p className="text-[10px] text-ink-subtle italic max-w-[18rem] text-right">
          Cascades to trader/investor profile, trades, intents, watchlist. Audit row
          is preserved.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-none border border-danger/30 bg-danger/5 p-4 max-w-md">
      <p className="text-sm font-semibold text-danger">Confirm deletion</p>
      <p className="text-xs text-ink-muted mt-1 leading-relaxed">
        Type the user&apos;s email to confirm. This deletes their profile, every trade
        they recorded, every allocation intent involving them, and every watchlist
        item — irreversible. The admin audit log row is preserved.
      </p>
      <p className="mt-3 text-xs text-ink-subtle">
        Email: <span className="nums text-ink">{email}</span>
      </p>
      <Input
        className="mt-2 nums"
        value={typed}
        onChange={(e) => setTyped(e.target.value)}
        placeholder={email}
        autoFocus
        disabled={busy}
      />
      <div className="flex items-center gap-2 mt-3">
        <Button
          size="sm"
          onClick={onDelete}
          disabled={!canDelete}
          className="bg-danger hover:bg-danger/90 text-canvas"
        >
          {busy ? 'Deleting…' : 'Delete permanently'}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            setConfirming(false);
            setTyped('');
            setError(null);
          }}
          disabled={busy}
        >
          Cancel
        </Button>
      </div>
      {error && <p className="text-xs text-danger mt-2">{error}</p>}
    </div>
  );
}
