'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { parseTradesCsv, type ParseError } from '@/lib/csv-trades';

const SAMPLE_CSV = `executed_at,instrument,side,qty,price
2025-06-01T14:30:00Z,AAPL,buy,10,205.50
2025-06-05T19:45:00Z,AAPL,sell,10,212.20
2025-06-10T15:00:00Z,NVDA,buy,20,115.00
2025-06-18T20:00:00Z,NVDA,sell,20,124.10
2025-06-20T14:30:00Z,MSFT,buy,5,440.00
2025-06-28T19:00:00Z,MSFT,sell,5,435.50
2025-07-02T15:00:00Z,SPY,buy,30,555.00
2025-07-12T19:00:00Z,SPY,sell,30,562.40
`;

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
  const [csv, setCsv] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const parsed = useMemo(() => (csv.trim() ? parseTradesCsv(csv) : { trades: [], errors: [] }), [csv]);
  const computedSlug = slugTouched ? slug : slugify(displayName);

  const canSubmit =
    !submitting &&
    displayName.length >= 2 &&
    computedSlug.length >= 3 &&
    /^[a-z0-9-]+$/.test(computedSlug) &&
    parsed.trades.length > 0 &&
    parsed.errors.length === 0;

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
          trades: parsed.trades,
        }),
      });
      const body = (await res.json()) as { ok?: boolean; slug?: string; error?: string };
      if (!res.ok || !body.ok) {
        setServerError(body.error ?? `Request failed (${res.status})`);
        setSubmitting(false);
        return;
      }
      router.push(`/t/${body.slug}` as `/t/${string}`);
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
            <span className="text-sm text-ink-subtle">tim/t/</span>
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
            className="flex w-full rounded-md border border-ink/15 bg-canvas px-3 py-2 text-sm placeholder:text-ink-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1 min-h-[7rem]"
            value={strategy}
            onChange={(e) => setStrategy(e.target.value)}
            maxLength={4000}
            disabled={submitting}
          />
        </Field>
        <Field
          label="Performance fee"
          hint="Your share of profits you generate for investors. Typical: 15–25%."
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
        <legend className="text-sm font-medium text-ink mb-1">Trade history</legend>
        <p className="text-xs text-ink-muted">
          Paste a CSV of executions. Required columns: executed_at, instrument, side, qty,
          price. Aliases like &quot;date&quot;, &quot;symbol&quot;, &quot;quantity&quot;,
          &quot;action&quot; all work. Side accepts buy/sell/long/short/B/S.
        </p>
        <div className="flex items-center justify-between gap-2 mb-1">
          <button
            type="button"
            onClick={() => setCsv(SAMPLE_CSV)}
            className="text-xs text-accent hover:underline"
          >
            Insert sample CSV
          </button>
          <span className="text-xs text-ink-subtle">
            {parsed.trades.length} parsed
            {parsed.errors.length > 0 && (
              <>
                {' '}· <span className="text-danger">{parsed.errors.length} error(s)</span>
              </>
            )}
          </span>
        </div>
        <textarea
          className="flex w-full rounded-md border border-ink/15 bg-canvas px-3 py-2 text-xs font-mono placeholder:text-ink-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1 min-h-[14rem]"
          value={csv}
          onChange={(e) => setCsv(e.target.value)}
          placeholder="executed_at,instrument,side,qty,price&#10;2025-06-01T14:30:00Z,AAPL,buy,10,205.50"
          disabled={submitting}
        />
        {parsed.errors.length > 0 && (
          <ul className="text-xs text-danger space-y-1 mt-1">
            {parsed.errors.slice(0, 5).map((e: ParseError, i) => (
              <li key={i}>
                Line {e.line}: {e.message}
              </li>
            ))}
            {parsed.errors.length > 5 && (
              <li>… and {parsed.errors.length - 5} more.</li>
            )}
          </ul>
        )}
      </fieldset>

      <div className="flex items-center justify-between border-t border-ink/10 pt-6">
        <p className="text-xs text-ink-subtle max-w-md">
          By submitting, you confirm these trades reflect your actual executions and you
          understand we&apos;ll publish a verifiable public profile based on them.
        </p>
        <Button type="submit" size="lg" disabled={!canSubmit}>
          {submitting ? 'Publishing…' : `Publish profile (${parsed.trades.length} trades)`}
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
    <div>
      <label className="block text-sm font-medium mb-1">{label}</label>
      {children}
      {hint && <p className="text-xs text-ink-subtle mt-1">{hint}</p>}
    </div>
  );
}
