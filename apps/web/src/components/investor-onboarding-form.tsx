'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from './ui/button';
import { Input } from './ui/input';

export function InvestorOnboardingForm() {
  const router = useRouter();
  const [displayName, setDisplayName] = useState('');
  const [accreditedSelfDeclared, setAccreditedSelfDeclared] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/investor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ displayName, accreditedSelfDeclared }),
      });
      const body = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !body.ok) {
        setError(body.error ?? `Request failed (${res.status})`);
        setSubmitting(false);
        return;
      }
      router.push('/dashboard');
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-6 max-w-lg" noValidate>
      <div>
        <label htmlFor="displayName" className="block text-sm font-medium mb-1">
          Display name
        </label>
        <Input
          id="displayName"
          required
          maxLength={120}
          placeholder="How you'd like to be referred to in your dashboard."
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          disabled={submitting}
        />
        <p className="text-xs text-ink-subtle mt-1">
          Not shown publicly. Traders see only that an accredited investor is interested.
        </p>
      </div>

      <fieldset className="border border-ink/10 rounded-none p-4">
        <legend className="text-sm font-medium px-1">Accredited investor self-declaration</legend>
        <label className="flex items-start gap-3 text-sm cursor-pointer">
          <input
            type="checkbox"
            className="mt-1 h-4 w-4 accent-accent"
            checked={accreditedSelfDeclared}
            onChange={(e) => setAccreditedSelfDeclared(e.target.checked)}
            disabled={submitting}
          />
          <span className="text-ink-muted leading-relaxed">
            I qualify as an accredited investor under SEC Rule 501: net worth over $1M
            (excluding primary residence) <em>or</em> annual income over $200K ($300K joint)
            for the past two years with reasonable expectation of the same this year.
          </span>
        </label>
        <p className="mt-3 text-xs text-ink-subtle">
          This is a self-declaration. Before any actual allocation, formal verification will
          be required through Parallel Markets per SEC Rule 506(c).
        </p>
      </fieldset>

      <div className="flex items-center justify-between">
        <Button type="submit" disabled={submitting || !displayName}>
          {submitting ? 'Creating…' : 'Create investor profile'}
        </Button>
        {error && <p className="text-sm text-danger">{error}</p>}
      </div>
    </form>
  );
}
