'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from './ui/button';
import { Input } from './ui/input';

function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 60);
}

export function TraderOnboardingForm({ defaultEmail }: { defaultEmail: string }) {
  const router = useRouter();
  const [displayName, setDisplayName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [bio, setBio] = useState('');
  const [strategy, setStrategy] = useState('');
  const [feePct, setFeePct] = useState(20);
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const computedSlug = slugTouched ? slug : slugify(displayName);

  const canSubmit =
    !submitting &&
    displayName.length >= 2 &&
    computedSlug.length >= 3 &&
    /^[a-z0-9-]+$/.test(computedSlug);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;

    setSubmitting(true);
    setServerError(null);

    try {
      const res = await fetch('/api/trader/onboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          displayName,
          publicSlug: computedSlug,
          bio,
          strategyDescription: strategy,
          performanceFeeShare: feePct / 100,
        }),
      });

      const body = (await res.json()) as {
        ok?: boolean;
        redirect?: string;
        error?: string;
      };

      if (!res.ok || !body.ok) {
        setServerError(body.error ?? `Request failed (${res.status})`);
        setSubmitting(false);
        return;
      }

      router.push(body.redirect ?? '/dashboard/paper');
      router.refresh();
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Network error.');
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-8" noValidate>
      <fieldset className="space-y-4">
        <legend className="text-sm font-medium text-ink mb-2">Profile</legend>
        <Field label="Display name" hint="How the marketplace and your profile page refer to you.">
          <Input
            required
            maxLength={120}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder={defaultEmail.split('@')[0] ?? 'e.g. QuantFlow'}
            disabled={submitting}
          />
        </Field>
        <Field
          label="Public slug"
          hint="Your profile URL. Lowercase letters, numbers, and hyphens."
        >
          <div className="flex items-center gap-2 nums">
            <span className="text-sm text-ink-subtle">sisul/t/</span>
            <Input
              required
              value={computedSlug}
              onChange={(e) => {
                setSlugTouched(true);
                setSlug(slugify(e.target.value));
              }}
              disabled={submitting}
              className="flex-1 font-mono"
            />
          </div>
        </Field>
        <Field label="Short bio" hint="One or two sentences, ~140 chars.">
          <Input
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            maxLength={300}
            disabled={submitting}
          />
        </Field>
        <Field
          label="Strategy description"
          hint="What you trade, when, and how. Investors decide here. Markdown not yet supported."
        >
          <textarea
            className="flex w-full rounded-xl border border-ink/15 bg-canvas px-3 py-2 text-sm placeholder:text-ink-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1 min-h-[7rem]"
            value={strategy}
            onChange={(e) => setStrategy(e.target.value)}
            maxLength={4000}
            disabled={submitting}
          />
        </Field>
        <Field
          label="Performance fee"
          hint="Your share of profits you generate for investors. Typical: 15 to 25%."
        >
          <div className="flex items-center gap-3">
            <input
              type="range"
              min={5}
              max={30}
              step={1}
              value={feePct}
              onChange={(e) => setFeePct(Number(e.target.value))}
              disabled={submitting}
              className="flex-1"
            />
            <span className="nums w-12 text-right">{feePct}%</span>
          </div>
        </Field>
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="text-sm font-medium text-ink mb-1">Paper desk</legend>
        <p className="text-xs text-ink-muted leading-relaxed">
          Sisul creates a simulated paper trading desk for this trader account. You can place
          paper orders from the dashboard immediately after signup, and the ledger stays inside
          the app.
        </p>
      </fieldset>

      <div className="flex items-center justify-between border-t border-line pt-6">
        <p className="text-xs text-ink-subtle max-w-md">
          By submitting, you create your trader profile and paper desk. No broker import is
          required at this step.
        </p>
        <Button type="submit" size="lg" disabled={!canSubmit}>
          {submitting ? 'Creating…' : 'Create trader profile'}
        </Button>
      </div>

      {serverError && (
        <p className="text-sm text-danger" aria-live="polite">
          {serverError}
        </p>
      )}
    </form>
  );
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-sm font-medium text-ink">{label}</span>
        {hint && <span className="text-xs text-ink-subtle">{hint}</span>}
      </div>
      {children}
    </label>
  );
}
