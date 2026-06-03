'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from './ui/button';
import { Input } from './ui/input';

type Props = {
  loiId: string;
  /** Investor's display name, prefilled into the signature field. */
  defaultName: string;
  /** Investor's email — shown read-only so they can confirm they're signed in
   *  as the right person before attesting. */
  investorEmail: string;
};

/**
 * Self-attestation signature form for the pre-license LOI sandbox.
 *
 * The form does the minimum that makes the attestation defensible as a
 * declaration of intent:
 *  - The user must type their legal name explicitly (no pre-checked box).
 *  - We display the email they're signed in as so they confirm identity.
 *  - We require an "I am the named investor" confirmation checkbox.
 *
 * Production swaps this entire component for a DocuSign embedded signing
 * iframe; the surrounding page stays the same.
 */
export function LoiSignForm({ loiId, defaultName, investorEmail }: Props) {
  const router = useRouter();
  const [signatureName, setSignatureName] = useState(defaultName);
  const [confirmed, setConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/intent/loi', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ loiId, signatureName }),
      });
      const body = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !body.ok) {
        setError(body.error ?? `Request failed (${res.status})`);
        setSubmitting(false);
        return;
      }
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error.');
      setSubmitting(false);
    }
  }

  const canSubmit = confirmed && signatureName.trim().length >= 2 && !submitting;

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="rounded-none border border-warn/30 bg-warn/5 p-3.5 text-xs text-warn/90 leading-relaxed">
        <strong className="text-warn">Pre-launch sandbox signature.</strong> Pre-license,
        identity is verified only by email-account access (no magic-link, no government
        ID). This Letter is explicitly non-binding and does not satisfy the E-SIGN Act.
        Production will route through DocuSign with verified identity before any real
        allocation.
      </div>

      <div>
        <label
          htmlFor="signatureName"
          className="block text-xs uppercase tracking-wider text-ink-subtle mb-1"
        >
          Sign as (legal name)
        </label>
        <Input
          id="signatureName"
          required
          minLength={2}
          maxLength={200}
          value={signatureName}
          onChange={(e) => setSignatureName(e.target.value)}
          disabled={submitting}
        />
        <p className="text-xs text-ink-subtle mt-1">
          Signing as <span className="nums">{investorEmail}</span>. Typed name acts as
          your self-attested signature for this pre-license, non-binding Letter.
        </p>
      </div>

      <label className="flex items-start gap-3 text-sm cursor-pointer">
        <input
          type="checkbox"
          className="mt-1 h-4 w-4 accent-accent"
          checked={confirmed}
          onChange={(e) => setConfirmed(e.target.checked)}
          disabled={submitting}
        />
        <span className="text-ink-muted leading-relaxed">
          I am the named Investor and I intend in good faith to allocate the amount
          stated above when the platform is legally able to accept it. I understand
          this Letter is non-binding and that no money moves at signing.
        </span>
      </label>

      <div className="flex items-center gap-3 pt-2">
        <Button type="submit" disabled={!canSubmit}>
          {submitting ? 'Signing…' : 'Sign Letter of Intent'}
        </Button>
        {error && <span className="text-sm text-danger">{error}</span>}
      </div>
    </form>
  );
}
