'use client';

import { useMemo } from 'react';

export type MirrorEquityPoint = {
  at: string;
  trader_equity: number;
  investor_equity: number;
};

type Props = {
  points: MirrorEquityPoint[];
  /** Trader's starting NAV ($100K default in the simulation). */
  traderStartingEquity: number;
  /** Investor's allocation amount. */
  investorAllocation: number;
  height?: number;
};

/**
 * Side-by-side equity curves rendered as a single SVG. Both lines plot on
 * *normalized* axes (return %) so a $50K investor account and a $100K
 * trader account overlay perfectly — the demo "look, your account moves
 * in exact lockstep with the trader's" lives or dies on this overlay.
 */
export function MirrorEquityChart({
  points,
  traderStartingEquity,
  investorAllocation,
  height = 320,
}: Props) {
  const { traderPath, investorPath, lo, hi } = useMemo(() => {
    if (points.length === 0) {
      return { traderPath: '', investorPath: '', lo: 0, hi: 0 };
    }
    const W = 1000;
    const H = 400;
    const PAD_Y = 24;

    // Normalize both series to return % so they share an axis.
    const traderReturns = points.map((p) => (p.trader_equity - traderStartingEquity) / traderStartingEquity);
    const investorReturns = points.map(
      (p) => (p.investor_equity - investorAllocation) / investorAllocation,
    );
    const all = [0, ...traderReturns, ...investorReturns];
    const lo = Math.min(...all);
    const hi = Math.max(...all);
    const range = hi - lo || 1;

    const xs = points.map((_, i) => (i / Math.max(points.length - 1, 1)) * W);
    const y = (v: number) => H - PAD_Y - ((v - lo) / range) * (H - 2 * PAD_Y);

    const toPath = (series: number[]): string =>
      series.map((v, i) => `${i === 0 ? 'M' : 'L'}${xs[i]?.toFixed(2)} ${y(v).toFixed(2)}`).join(' ');

    return {
      traderPath: toPath(traderReturns),
      investorPath: toPath(investorReturns),
      lo,
      hi,
    };
  }, [points, traderStartingEquity, investorAllocation]);

  return (
    <div style={{ height }}>
      <svg
        viewBox="0 0 1000 400"
        preserveAspectRatio="none"
        className="w-full h-full"
        role="img"
        aria-label="Trader vs investor equity curve"
      >
        {/* Zero baseline */}
        <line
          x1={0}
          x2={1000}
          y1={400 - 24 - ((0 - lo) / (hi - lo || 1)) * (400 - 48)}
          y2={400 - 24 - ((0 - lo) / (hi - lo || 1)) * (400 - 48)}
          stroke="rgba(255, 255, 255, 0.18)"
          strokeWidth={1}
          strokeDasharray="6 6"
          vectorEffect="non-scaling-stroke"
        />
        {/* Trader (electric blue) under */}
        <path
          d={traderPath}
          fill="none"
          stroke="#5B9BFF"
          strokeWidth={2.5}
          strokeOpacity={0.7}
          strokeLinejoin="round"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
        {/* Investor (emerald) on top */}
        <path
          d={investorPath}
          fill="none"
          stroke="#34D399"
          strokeWidth={2.5}
          strokeLinejoin="round"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
          strokeDasharray="2 4"
        />
      </svg>
      <div className="flex items-center gap-5 text-xs text-ink-muted mt-2 px-1 nums">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2 w-3 rounded-sm bg-accent/70" />
          Trader (return %)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2 w-3 rounded-sm border border-success" />
          Your mirrored account (return %)
        </span>
        <span className="ml-auto">
          {(lo * 100).toFixed(1)}% — {(hi * 100).toFixed(1)}%
        </span>
      </div>
    </div>
  );
}
