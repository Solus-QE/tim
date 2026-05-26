'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { parseTradesCsv, type ParseError, type ParsedTrade } from '@/lib/csv-trades';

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

type Source = 'csv' | 'ibkr';

type IbkrPreview = {
  backend: 'mock' | 'sandbox' | 'live';
  accountId: string;
  trades: ParsedTrade[];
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

  // Trade-history sources -----------------------------------------------------
  const [source, setSource] = useState<Source>('csv');
  // CSV source
  const [csv, setCsv] = useState('');
  // IBKR source
  const [ibkrAccount, setIbkrAccount] = useState('');
  const [ibkrDays, setIbkrDays] = useState(90);
  const [ibkrFetching, setIbkrFetching] = useState(false);
  const [ibkrError, setIbkrError] = useState<string | null>(null);
  const [ibkrPreview, setIbkrPreview] = useState<IbkrPreview | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const csvParsed = useMemo(
    () => (csv.trim() ? parseTradesCsv(csv) : { trades: [], errors: [] }),
    [csv],
  );

  const trades: ParsedTrade[] = source === 'csv' ? csvParsed.trades : (ibkrPreview?.trades ?? []);
  const parseErrors: ParseError[] = source === 'csv' ? csvParsed.errors : [];

  const computedSlug = slugTouched ? slug : slugify(displayName);

  const canSubmit =
    !submitting &&
    displayName.length >= 2 &&
    computedSlug.length >= 3 &&
    /^[a-z0-9-]+$/.test(computedSlug) &&
    trades.length > 0 &&
    parseErrors.length === 0;

  async function fetchFromIbkr() {
    setIbkrError(null);
    setIbkrFetching(true);
    try {
      const res = await fetch('/api/trader/ibkr-preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accountId: ibkrAccount.trim() || undefined,
          days: ibkrDays,
        }),
      });
      const body = (await res.json()) as
        | {
            ok: true;
            backend: 'mock' | 'sandbox' | 'live';
            accountId: string;
            tradeCount: number;
            trades: Array<{
              instrument: string;
              side: 'buy' | 'sell';
              qty: string;
              price: string;
              executed_at: string;
              ibkr_exec_id: string;
              ibkr_account: string;
            }>;
          }
        | { ok: false; error: string };
      if (!res.ok || !body.ok) {
        setIbkrPreview(null);
        setIbkrError(
          (body as { ok: false; error: string }).error ?? `Request failed (${res.status})`,
        );
        return;
      }
      // Re-shape to the same ParsedTrade contract the CSV parser produces.
      const reshaped: ParsedTrade[] = body.trades.map((t) => ({
        instrument: t.instrument,
        side: t.side,
        qty: t.qty,
        price: t.price,
        executed_at: t.executed_at,
        ibkr_exec_id: t.ibkr_exec_id,
        ibkr_account: t.ibkr_account,
      }));
      setIbkrPreview({
        backend: body.backend,
        accountId: body.accountId,
        trades: reshaped,
      });
    } catch (err) {
      setIbkrPreview(null);
      setIbkrError(err instanceof Error ? err.message : 'Network error.');
    } finally {
      setIbkrFetching(false);
    }
  }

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
          trades,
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

        {/* Source switcher */}
        <div className="inline-flex rounded-md border border-ink/15 p-0.5 bg-canvas-alt text-xs">
          <SourceTab
            active={source === 'csv'}
            onClick={() => setSource('csv')}
            disabled={submitting}
          >
            Paste CSV
          </SourceTab>
          <SourceTab
            active={source === 'ibkr'}
            onClick={() => setSource('ibkr')}
            disabled={submitting}
          >
            Connect IBKR
          </SourceTab>
        </div>

        {source === 'csv' ? (
          <>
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
                {csvParsed.trades.length} parsed
                {csvParsed.errors.length > 0 && (
                  <>
                    {' '}· <span className="text-danger">{csvParsed.errors.length} error(s)</span>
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
            {csvParsed.errors.length > 0 && (
              <ul className="text-xs text-danger space-y-1 mt-1">
                {csvParsed.errors.slice(0, 5).map((e: ParseError, i) => (
                  <li key={i}>
                    Line {e.line}: {e.message}
                  </li>
                ))}
                {csvParsed.errors.length > 5 && (
                  <li>… and {csvParsed.errors.length - 5} more.</li>
                )}
              </ul>
            )}
          </>
        ) : (
          <IbkrSourcePanel
            account={ibkrAccount}
            onAccountChange={setIbkrAccount}
            days={ibkrDays}
            onDaysChange={setIbkrDays}
            fetching={ibkrFetching}
            preview={ibkrPreview}
            error={ibkrError}
            onFetch={fetchFromIbkr}
            disabled={submitting}
          />
        )}
      </fieldset>

      <div className="flex items-center justify-between border-t border-ink/10 pt-6">
        <p className="text-xs text-ink-subtle max-w-md">
          By submitting, you confirm these trades reflect your actual executions and you
          understand we&apos;ll publish a verifiable public profile based on them.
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

function SourceTab({
  active,
  onClick,
  disabled,
  children,
}: {
  active: boolean;
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={
        'px-3 py-1.5 rounded-sm transition-colors ' +
        (active
          ? 'bg-canvas text-ink shadow-sm font-medium'
          : 'text-ink-muted hover:text-ink')
      }
      aria-pressed={active}
    >
      {children}
    </button>
  );
}

function IbkrSourcePanel({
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
  preview: IbkrPreview | null;
  error: string | null;
  onFetch: () => void;
  disabled?: boolean;
}) {
  return (
    <div className="space-y-3">
      <p className="text-xs text-ink-muted leading-relaxed">
        Pull your verified executions directly from Interactive Brokers. In dev the engine
        uses a deterministic{' '}
        <span className="font-mono text-ink">mock</span> backend so you can see the flow
        end-to-end without API credentials; flip{' '}
        <span className="font-mono text-ink">IBKR_BACKEND=sandbox</span> in <span className="font-mono">.env</span>{' '}
        once TWS/Gateway is configured (see <span className="font-mono">docs/ibkr-setup.md</span>).
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_auto] gap-3 items-end">
        <Field
          label="IBKR account ID"
          hint="Leave blank to use the first managed account on the configured TWS/Gateway."
        >
          <Input
            value={account}
            onChange={(e) => onAccountChange(e.target.value)}
            placeholder="DU0000001"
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
        <div className="rounded-md border border-danger/30 bg-danger/5 p-3 text-sm text-danger">
          {error}
        </div>
      )}

      {preview && !error && (
        <div className="rounded-md border border-ink/10 bg-canvas-alt p-3 text-sm">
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
                    <tr key={t.ibkr_exec_id ?? `${t.executed_at}-${t.instrument}`}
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
