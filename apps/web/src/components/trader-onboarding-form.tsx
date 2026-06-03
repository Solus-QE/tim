'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from './ui/button';
import { Input } from './ui/input';

/**
 * Trader onboarding.
 *
 * Trade history comes from Alpaca only — the verification thesis of the
 * platform is "we read your real broker history, hash it, and pin it." A
 * user-pasted CSV would let anyone fabricate a track record and get a
 * cryptographically valid (but factually meaningless) marketplace listing.
 *
 * Dev/demo onboarding still works without an Alpaca account: the engine's
 * deterministic `mock` backend returns synthetic trades (no credentials),
 * and the UI clearly labels the source as `mock`. Real onboarding uses an
 * Alpaca paper account by setting ALPACA_BACKEND=paper with API keys (see
 * docs/alpaca-setup.md).
 */

type ImportedTrade = {
  instrument: string;
  side: 'buy' | 'sell';
  qty: string;
  price: string;
  executed_at: string;
  alpaca_exec_id: string;
  alpaca_account: string;
};

type AlpacaPreview = {
  backend: 'mock' | 'paper' | 'live';
  accountId: string;
  trades: ImportedTrade[];
};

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

  // Alpaca import state
  const [alpacaAccount, setAlpacaAccount] = useState('');
  const [alpacaDays, setAlpacaDays] = useState(90);
  const [alpacaFetching, setAlpacaFetching] = useState(false);
  const [alpacaError, setAlpacaError] = useState<string | null>(null);
  const [alpacaPreview, setAlpacaPreview] = useState<AlpacaPreview | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const trades: ImportedTrade[] = alpacaPreview?.trades ?? [];
  const computedSlug = slugTouched ? slug : slugify(displayName);

  const canSubmit =
    !submitting &&
    displayName.length >= 2 &&
    computedSlug.length >= 3 &&
    /^[a-z0-9-]+$/.test(computedSlug) &&
    trades.length > 0;

  async function fetchFromAlpaca() {
    setAlpacaError(null);
    setAlpacaFetching(true);
    try {
      const res = await fetch('/api/trader/alpaca-preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accountId: alpacaAccount.trim() || undefined,
          days: alpacaDays,
        }),
      });
      const body = (await res.json()) as
        | {
            ok: true;
            backend: 'mock' | 'paper' | 'live';
            accountId: string;
            tradeCount: number;
            trades: ImportedTrade[];
          }
        | { ok: false; error: string };
      if (!res.ok || !body.ok) {
        setAlpacaPreview(null);
        setAlpacaError(
          (body as { ok: false; error: string }).error ?? `Request failed (${res.status})`,
        );
        return;
      }
      setAlpacaPreview({
        backend: body.backend,
        accountId: body.accountId,
        trades: body.trades,
      });
    } catch (err) {
      setAlpacaPreview(null);
      setAlpacaError(err instanceof Error ? err.message : 'Network error.');
    } finally {
      setAlpacaFetching(false);
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit || !alpacaPreview || trades.length === 0) return;
    setSubmitting(true);
    setServerError(null);
    try {
      // We send the snapshot summary, NOT the trade array. The server
      // re-fetches from Alpaca directly and refuses to publish if the snapshot
      // doesn't match what the user reviewed (drift detection).
      const res = await fetch('/api/trader/onboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          displayName,
          publicSlug: computedSlug,
          bio,
          strategyDescription: strategy,
          performanceFeeShare: feePct / 100,
          alpacaAccountId: alpacaAccount.trim() || undefined,
          days: alpacaDays,
          expectedTradeCount: trades.length,
          expectedFirstExecId: trades[0]!.alpaca_exec_id,
          expectedLastExecId: trades[trades.length - 1]!.alpaca_exec_id,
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
            className="flex w-full rounded-none border border-ink/15 bg-canvas px-3 py-2 text-sm placeholder:text-ink-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1 min-h-[7rem]"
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
        <p className="text-xs text-ink-muted leading-relaxed">
          Sisul only accepts executions pulled directly from your broker. This is the
          verification thesis: investors trust the chain because the input comes from a
          source we don&apos;t control. User-pasted trade lists would defeat that. In
          dev the engine uses a deterministic <span className="font-mono text-ink">mock</span>{' '}
          backend so you can see the end-to-end flow without credentials; real onboarding
          uses an Alpaca paper account by setting{' '}
          <span className="font-mono text-ink">ALPACA_BACKEND=paper</span> with API keys in{' '}
          <span className="font-mono">.env</span> (see{' '}
          <span className="font-mono">docs/alpaca-setup.md</span>).
        </p>

        <AlpacaSourcePanel
          account={alpacaAccount}
          onAccountChange={setAlpacaAccount}
          days={alpacaDays}
          onDaysChange={setAlpacaDays}
          fetching={alpacaFetching}
          preview={alpacaPreview}
          error={alpacaError}
          onFetch={fetchFromAlpaca}
          disabled={submitting}
        />
      </fieldset>

      <div className="flex items-center justify-between border-t border-ink/10 pt-6">
        <p className="text-xs text-ink-subtle max-w-md">
          By submitting, you confirm these executions are from your real broker account
          and you understand we&apos;ll publish a verifiable public profile based on them.
        </p>
        <Button type="submit" size="lg" disabled={!canSubmit}>
          {submitting ? 'Publishing…' : `Publish profile (${trades.length} trades)`}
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

function AlpacaSourcePanel({
  account,
  onAccountChange,
  days,
  onDaysChange,
  fetching,
  preview,
  error,
  onFetch,
  disabled,
}: {
  account: string;
  onAccountChange: (v: string) => void;
  days: number;
  onDaysChange: (v: number) => void;
  fetching: boolean;
  preview: AlpacaPreview | null;
  error: string | null;
  onFetch: () => void;
  disabled?: boolean;
}) {
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_auto] gap-3 items-end">
        <Field
          label="Alpaca account"
          hint="Leave blank to use the account tied to the configured Alpaca API keys."
        >
          <Input
            value={account}
            onChange={(e) => onAccountChange(e.target.value)}
            placeholder="(optional)"
            disabled={fetching || disabled}
            maxLength={32}
            className="font-mono"
          />
        </Field>
        <Field label="Lookback (days)" hint=" ">
          <Input
            type="number"
            min={1}
            max={730}
            step={1}
            value={days}
            onChange={(e) => onDaysChange(Math.max(1, Math.min(730, Number(e.target.value) || 90)))}
            disabled={fetching || disabled}
            className="font-mono w-28"
          />
        </Field>
        <Button
          type="button"
          variant="outline"
          onClick={onFetch}
          disabled={fetching || disabled}
        >
          {fetching ? 'Fetching…' : preview ? 'Re-fetch' : 'Fetch trades'}
        </Button>
      </div>

      {error && (
        <div className="rounded-none border border-danger/30 bg-danger/5 p-3 text-sm text-danger">
          {error}
        </div>
      )}

      {preview && !error && (
        <div className="rounded-none border border-ink/10 bg-canvas-alt p-3 text-sm">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div>
              Fetched <strong className="nums">{preview.trades.length}</strong> trade
              {preview.trades.length === 1 ? '' : 's'} from account{' '}
              <span className="font-mono text-xs">{preview.accountId}</span>
              {preview.backend === 'mock' && (
                <span className="ml-2 inline-block rounded-sm border border-warn/30 bg-warn/10 text-warn text-[10px] uppercase tracking-wider px-1.5 py-0.5 font-semibold">
                  mock
                </span>
              )}
            </div>
            {preview.trades.length > 0 && (
              <span className="text-xs text-ink-subtle nums">
                {preview.trades[0]!.executed_at.slice(0, 10)} →{' '}
                {preview.trades[preview.trades.length - 1]!.executed_at.slice(0, 10)}
              </span>
            )}
          </div>
          {preview.trades.length > 0 && (
            <div className="mt-3 overflow-hidden rounded border border-ink/10 max-h-48 overflow-y-auto">
              <table className="w-full text-xs nums">
                <thead className="bg-canvas text-ink-subtle uppercase tracking-wider">
                  <tr>
                    <th className="text-left p-2">Date</th>
                    <th className="text-left p-2">Symbol</th>
                    <th className="text-left p-2">Side</th>
                    <th className="text-right p-2">Qty</th>
                    <th className="text-right p-2">Price</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.trades.slice(0, 20).map((t) => (
                    <tr key={t.alpaca_exec_id ?? `${t.executed_at}-${t.instrument}`}
                        className="border-t border-ink/5">
                      <td className="p-2 text-ink-subtle">{t.executed_at.slice(0, 10)}</td>
                      <td className="p-2 font-medium font-mono">{t.instrument}</td>
                      <td className={`p-2 ${t.side === 'buy' ? 'text-success' : 'text-danger'}`}>
                        {t.side.toUpperCase()}
                      </td>
                      <td className="p-2 text-right">{t.qty}</td>
                      <td className="p-2 text-right">${t.price}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {preview.trades.length > 20 && (
                <p className="text-xs text-ink-subtle p-2 text-center bg-canvas-alt border-t border-ink/5">
                  + {preview.trades.length - 20} more trades will be included.
                </p>
              )}
            </div>
          )}
          {preview.trades.length === 0 && (
            <p className="text-xs text-ink-subtle mt-2">
              No trades in the lookback window. Try a longer window.
            </p>
          )}
        </div>
      )}

      {!preview && !error && !fetching && (
        <p className="text-xs text-ink-subtle">
          Click <em>Fetch trades</em> to load executions. You can review before publishing.
        </p>
      )}
    </div>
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
