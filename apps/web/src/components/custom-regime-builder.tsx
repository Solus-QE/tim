'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

/** One injected single-day shock, as edited in the form (strings while typing). */
type ShockRow = { day: string; pct: string };

export type CustomRegimeInitial = {
  muPct: number;
  sigmaPct: number;
  days: number;
  shocks: { day: number; pct: number }[];
  name: string;
};

const MAX_SHOCK_ROWS = 6;

// Quick-fill presets. Percentages are annualized drift / vol; shocks are
// single-day percentage moves. These exist so the builder is usable in one
// click — and so the demo lands a meaningful curve without fiddling.
const PRESETS: {
  label: string;
  muPct: number;
  sigmaPct: number;
  days: number;
  shocks: { day: number; pct: number }[];
}[] = [
  { label: 'Mild bear', muPct: -15, sigmaPct: 22, days: 180, shocks: [] },
  {
    label: 'Deep crash',
    muPct: -45,
    sigmaPct: 55,
    days: 200,
    shocks: [{ day: 30, pct: -18 }],
  },
  { label: 'Melt-up', muPct: 55, sigmaPct: 16, days: 252, shocks: [] },
  { label: 'Vol storm', muPct: -5, sigmaPct: 70, days: 150, shocks: [] },
];

export function CustomRegimeBuilder({
  slug,
  initial,
}: {
  slug: string;
  initial?: CustomRegimeInitial | null;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [muPct, setMuPct] = useState(initial ? String(initial.muPct) : '8');
  const [sigmaPct, setSigmaPct] = useState(initial ? String(initial.sigmaPct) : '20');
  const [days, setDays] = useState(initial ? String(initial.days) : '252');
  const [name, setName] = useState(initial?.name ?? '');
  const [shocks, setShocks] = useState<ShockRow[]>(
    initial?.shocks.map((s) => ({ day: String(s.day), pct: String(s.pct) })) ?? [],
  );

  function applyPreset(p: (typeof PRESETS)[number]) {
    setMuPct(String(p.muPct));
    setSigmaPct(String(p.sigmaPct));
    setDays(String(p.days));
    setShocks(p.shocks.map((s) => ({ day: String(s.day), pct: String(s.pct) })));
  }

  function updateShock(i: number, field: keyof ShockRow, value: string) {
    setShocks((prev) => prev.map((s, idx) => (idx === i ? { ...s, [field]: value } : s)));
  }

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    // Form holds human-friendly percentages; the engine wants decimals. It
    // clamps everything server-side, so loose parsing here is safe.
    const mu = (Number.parseFloat(muPct) || 0) / 100;
    const sigma = (Number.parseFloat(sigmaPct) || 0) / 100;
    const d = Math.round(Number.parseFloat(days) || 252);

    const params = new URLSearchParams();
    params.set('custom', '1');
    params.set('mu', String(mu));
    params.set('sigma', String(sigma));
    params.set('days', String(d));

    const cleanShocks = shocks
      .map((s) => ({ day: Math.round(Number.parseFloat(s.day)), pct: Number.parseFloat(s.pct) }))
      .filter((s) => Number.isFinite(s.day) && Number.isFinite(s.pct));
    if (cleanShocks.length > 0) {
      // Encode as day:decimal pairs, e.g. "30:-0.18,60:0.1".
      params.set('shocks', cleanShocks.map((s) => `${s.day}:${s.pct / 100}`).join(','));
    }
    if (name.trim()) params.set('cname', name.trim().slice(0, 80));

    startTransition(() => {
      router.push(`/t/${slug}/stress?${params.toString()}`);
    });
  }

  return (
    <form onSubmit={submit} className="space-y-6">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] text-ink-subtle mr-1">Presets:</span>
        {PRESETS.map((p) => (
          <button
            key={p.label}
            type="button"
            onClick={() => applyPreset(p)}
            className="px-2.5 py-1 rounded border border-line bg-canvas-card text-xs text-ink-muted hover:border-ink/25 hover:text-ink transition-colors"
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-6 gap-y-4">
        <Field
          label="Annual drift"
          suffix="%"
          value={muPct}
          onChange={setMuPct}
          hint="−150 to 150"
        />
        <Field
          label="Annual volatility"
          suffix="%"
          value={sigmaPct}
          onChange={setSigmaPct}
          hint="2 to 150"
        />
        <Field label="Trading days" value={days} onChange={setDays} hint="20 to 504" />
        <div>
          <label className="text-[10px] uppercase tracking-[0.16em] text-ink-subtle font-medium">
            Name <span className="normal-case tracking-normal text-ink-subtle/70">(optional)</span>
          </label>
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="My scenario"
            maxLength={80}
            className="mt-1"
          />
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <p className="text-[10px] uppercase tracking-[0.16em] text-ink-subtle font-medium">
            Single-day shocks <span className="normal-case tracking-normal">(optional)</span>
          </p>
          {shocks.length < MAX_SHOCK_ROWS && (
            <button
              type="button"
              onClick={() => setShocks((prev) => [...prev, { day: '', pct: '' }])}
              className="text-xs text-ink-muted hover:text-ink transition-colors"
            >
              + Add shock
            </button>
          )}
        </div>
        {shocks.length === 0 ? (
          <p className="text-xs text-ink-subtle italic">
            None. Add a shock to drop (or spike) the market on a specific day — a
            gap-down, a flash crash, a relief rally.
          </p>
        ) : (
          <ul className="space-y-2">
            {shocks.map((s, i) => (
              <li key={i} className="flex items-end gap-3">
                <div className="w-24">
                  <label className="text-[10px] text-ink-subtle">Day</label>
                  <Input
                    type="number"
                    value={s.day}
                    onChange={(e) => updateShock(i, 'day', e.target.value)}
                    placeholder="30"
                    className="mt-0.5 h-9"
                  />
                </div>
                <div className="w-28">
                  <label className="text-[10px] text-ink-subtle">Move %</label>
                  <Input
                    type="number"
                    value={s.pct}
                    onChange={(e) => updateShock(i, 'pct', e.target.value)}
                    placeholder="-18"
                    className="mt-0.5 h-9"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setShocks((prev) => prev.filter((_, idx) => idx !== i))}
                  className="h-9 px-2 text-xs text-ink-subtle hover:text-danger transition-colors"
                  aria-label={`Remove shock ${i + 1}`}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="flex items-center gap-3">
        <Button type="submit" variant="primary" size="sm" disabled={isPending}>
          {isPending ? 'Running…' : 'Run custom regime'}
        </Button>
        <span className="text-xs text-ink-subtle">
          Deterministic and ephemeral — nothing is stored.
        </span>
      </div>
    </form>
  );
}

function Field({
  label,
  value,
  onChange,
  suffix,
  hint,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  suffix?: string;
  hint?: string;
}) {
  return (
    <div>
      <label className="text-[10px] uppercase tracking-[0.16em] text-ink-subtle font-medium">
        {label}
      </label>
      <div className="flex items-baseline gap-1">
        <Input
          type="number"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="mt-1"
        />
        {suffix && <span className="text-sm text-ink-subtle">{suffix}</span>}
      </div>
      {hint && <p className="mt-1 text-[11px] text-ink-subtle">{hint}</p>}
    </div>
  );
}
