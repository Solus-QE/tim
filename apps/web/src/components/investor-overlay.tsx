'use client';

/**
 * Investor-allocation overlay for the stress page.
 *
 * The simulator runs the policy on a $100K notional account. An investor who
 * mirrored this trader with an allocation of $A sees the *same* percentage
 * path scaled to $A — the mirror ratio is exactly linear (see the engine's
 * mirror replay: investor PnL = trader PnL × ratio, no rounding drift). So we
 * scale the already-fetched equity curve client-side; no extra engine call,
 * and the honest framing is "this is your dollars on the same simulated path,"
 * not a separate simulation.
 *
 * We also project the trader's high-watermark performance fee over the scaled
 * curve (display only) so the allocator sees gross vs after-fee. The fee math
 * mirrors the engine's authoritative version — see lib/performance-fee.ts.
 *
 * Surfaces the numbers an allocator actually weighs: projected ending balance
 * (gross and after-fee), the performance fee, the worst dollar drawdown from
 * peak, and the lowest the account would have sat — all in their own money.
 */

import { useMemo, useState } from 'react';
import { fmtPct, fmtPctUnsigned, fmtUsd } from '@/lib/utils';
import { highWatermarkFee } from '@/lib/performance-fee';

type Props = {
  /** Simulated policy equity curve (USD, on the sim's starting equity). */
  equityCurve: number[];
  /** The sim's starting equity (USD) the curve is denominated in. */
  startingEquity: number;
  /** Trader's performance-fee share (e.g. 0.20). Applied high-watermark. */
  feeShare: number;
  regimeName: string;
};

const PRESETS = [25_000, 50_000, 100_000, 250_000];
const MIN_ALLOC = 1_000;
const MAX_ALLOC = 100_000_000;

export function InvestorOverlay({ equityCurve, startingEquity, feeShare, regimeName }: Props) {
  const [allocation, setAllocation] = useState(50_000);

  const scaled = useMemo(() => {
    const ratio = startingEquity > 0 ? allocation / startingEquity : 0;
    const curve = equityCurve.map((v) => v * ratio);

    let ending = allocation;
    let lowest = allocation;
    let peak = curve.length > 0 ? curve[0]! : allocation;
    let maxDrawdownUsd = 0;
    let maxDrawdownPct = 0;
    for (const v of curve) {
      peak = Math.max(peak, v);
      if (v < lowest) lowest = v;
      const ddUsd = peak - v;
      if (ddUsd > maxDrawdownUsd) maxDrawdownUsd = ddUsd;
      if (peak > 0) maxDrawdownPct = Math.max(maxDrawdownPct, ddUsd / peak);
    }
    if (curve.length > 0) ending = curve[curve.length - 1]!;

    const totalReturn = allocation > 0 ? ending / allocation - 1 : 0;
    // High-watermark performance fee over the scaled curve (display only).
    const fee = highWatermarkFee(curve, feeShare, allocation);
    return { curve, ending, lowest, maxDrawdownUsd, maxDrawdownPct, totalReturn, fee };
  }, [allocation, equityCurve, startingEquity, feeShare]);

  const profit = scaled.ending - allocation;
  const netProfit = scaled.fee.netEnding - allocation;

  return (
    <div>
      {/* Allocation selector */}
      <div className="flex flex-wrap items-center gap-2">
        {PRESETS.map((amt) => {
          const active = allocation === amt;
          return (
            <button
              key={amt}
              type="button"
              onClick={() => setAllocation(amt)}
              className={
                'px-3 py-1.5 rounded-none border text-sm transition-all nums ' +
                (active
                  ? 'border-ink/40 bg-ink/5 text-ink font-medium'
                  : 'border-line bg-canvas-card text-ink-muted hover:border-ink/20 hover:text-ink')
              }
            >
              {fmtUsd(amt)}
            </button>
          );
        })}
        <label className="inline-flex items-center gap-2 text-sm text-ink-subtle">
          <span className="sr-only">Custom allocation in US dollars</span>
          <span aria-hidden>$</span>
          <input
            type="number"
            inputMode="numeric"
            min={MIN_ALLOC}
            max={MAX_ALLOC}
            step={1000}
            value={allocation}
            onChange={(e) => {
              const next = Number(e.target.value);
              if (!Number.isFinite(next)) return;
              setAllocation(Math.min(MAX_ALLOC, Math.max(MIN_ALLOC, Math.round(next))));
            }}
            className="w-32 rounded-none border border-line bg-canvas-card px-2.5 py-1.5 text-sm text-ink nums tabular-nums focus:outline-none focus-visible:ring-2 focus-visible:ring-ink/40"
          />
        </label>
      </div>

      {/* Scaled metrics: gross → fee → net, plus path risk. */}
      <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 gap-px bg-line border border-line">
        <OverlayMetric label="Allocation" value={fmtUsd(allocation)} />
        <OverlayMetric
          label="Ending (before fee)"
          value={fmtUsd(scaled.ending)}
          sub={`${profit >= 0 ? '+' : ''}${fmtUsd(profit)} · ${fmtPct(scaled.totalReturn)}`}
          tone={profit >= 0 ? 'positive' : 'negative'}
        />
        <OverlayMetric
          label="Performance fee"
          value={`−${fmtUsd(scaled.fee.totalFee)}`}
          sub={
            scaled.fee.effectiveFeeRate > 0
              ? `${(scaled.fee.effectiveFeeRate * 100).toFixed(1)}% of profit`
              : `${(feeShare * 100).toFixed(0)}% rate · no profit`
          }
        />
        <OverlayMetric
          label="Net to you (after fee)"
          value={fmtUsd(scaled.fee.netEnding)}
          sub={`${netProfit >= 0 ? '+' : ''}${fmtUsd(netProfit)} · ${fmtPct(scaled.fee.netReturn)}`}
          tone={netProfit >= 0 ? 'positive' : 'negative'}
        />
        <OverlayMetric
          label="Max drawdown"
          value={fmtUsd(scaled.maxDrawdownUsd)}
          sub={`${fmtPctUnsigned(scaled.maxDrawdownPct, 1)} from peak`}
          tone="negative"
        />
        <OverlayMetric
          label="Lowest balance"
          value={fmtUsd(scaled.lowest)}
          sub="trough of the path"
          tone={scaled.lowest < allocation ? 'negative' : undefined}
        />
      </div>

      {/* Scaled sparkline: gross path + dimmed after-fee path. */}
      <div className="mt-4 rounded-none border border-line bg-canvas-card p-3">
        <Sparkline curve={scaled.curve} netCurve={scaled.fee.netCurve} allocation={allocation} />
      </div>

      <p className="mt-3 text-xs text-ink-subtle italic leading-relaxed">
        Your dollars on the same simulated {regimeName} path — a linear scaling of
        the policy curve, not a separate simulation. Mirroring is exactly
        proportional, so the percentage path is identical at every allocation;
        only the dollar figures change. After-fee figures apply this trader&apos;s{' '}
        {(feeShare * 100).toFixed(0)}% performance fee on a high-watermark basis
        (you never pay twice for the same gain). Display only; behavioral
        simulation, not investment advice.
      </p>
    </div>
  );
}

function OverlayMetric({
  label,
  value,
  sub,
  tone,
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: 'positive' | 'negative';
}) {
  const cls =
    tone === 'positive' ? 'text-success' : tone === 'negative' ? 'text-danger' : 'text-ink';
  return (
    <div className="bg-canvas px-4 py-4">
      <p className="text-[10px] uppercase tracking-[0.16em] text-ink-subtle font-medium">
        {label}
      </p>
      <p className={`mt-2 text-lg nums tracking-tight font-medium leading-none ${cls}`}>
        {value}
      </p>
      {sub && <p className="mt-1.5 text-[11px] text-ink-subtle nums">{sub}</p>}
    </div>
  );
}

/** Sparkline of the scaled equity curve (gross + dimmed after-fee) with an
 *  allocation baseline. */
function Sparkline({
  curve,
  netCurve,
  allocation,
}: {
  curve: number[];
  netCurve: number[];
  allocation: number;
}) {
  const W = 600;
  const H = 56;
  const pad = 4;
  if (curve.length < 2) {
    return <div className="h-14" aria-hidden />;
  }
  const lo = Math.min(...curve, ...netCurve, allocation);
  const hi = Math.max(...curve, ...netCurve, allocation);
  const range = hi - lo || 1;
  const x = (i: number) => pad + (i / (curve.length - 1)) * (W - 2 * pad);
  const y = (v: number) => pad + (H - 2 * pad) - ((v - lo) / range) * (H - 2 * pad);
  const toPath = (c: number[]) =>
    c.map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const d = toPath(curve);
  const dNet = toPath(netCurve);
  const baselineY = y(allocation);
  const ending = curve[curve.length - 1]!;
  const up = ending >= allocation;
  const stroke = up ? 'rgb(22 163 74)' : 'rgb(220 38 38)';

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
      className="w-full h-14 block"
      role="img"
      aria-label="Scaled equity sparkline (gross and after-fee) with the starting-allocation baseline."
    >
      <line
        x1={pad}
        x2={W - pad}
        y1={baselineY}
        y2={baselineY}
        stroke="currentColor"
        strokeOpacity="0.2"
        strokeDasharray="3 3"
        vectorEffect="non-scaling-stroke"
      />
      {/* After-fee path (dimmed, finely dotted) */}
      <path
        d={dNet}
        fill="none"
        stroke={stroke}
        strokeOpacity="0.45"
        strokeWidth="1.5"
        strokeDasharray="1 3"
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
      {/* Gross path */}
      <path
        d={d}
        fill="none"
        stroke={stroke}
        strokeOpacity="0.9"
        strokeWidth="1.5"
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
