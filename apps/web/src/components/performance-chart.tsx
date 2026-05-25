'use client';

import { useMemo } from 'react';

export type EquityPoint = {
  /** ISO timestamp. */
  at: string;
  /** Equity in USD at that point. */
  equity: number;
};

type Props = {
  points: EquityPoint[];
  startingEquity: number;
  height?: number;
  /** Color is derived from final P&L direction. */
  className?: string;
};

/**
 * Lightweight SVG equity curve. We don't pull in recharts/d3 for a single
 * line chart - it keeps the bundle small and the code legible.
 *
 * The chart is drawn in SVG userspace coordinates (0..1000 x 0..400) and
 * scaled by the parent via the viewBox + preserveAspectRatio="none" - this
 * means the chart fills the container width without needing JS resize.
 */
export function PerformanceChart({ points, startingEquity, height = 280, className }: Props) {
  const { path, minY, maxY, isUp, baselineY } = useMemo(() => {
    if (points.length === 0) {
      return { path: '', minY: 0, maxY: 0, isUp: true, baselineY: 200 };
    }
    const W = 1000;
    const H = 400;
    const PAD_Y = 16;

    const equities = points.map((p) => p.equity);
    const lo = Math.min(startingEquity, ...equities);
    const hi = Math.max(startingEquity, ...equities);
    const range = hi - lo || 1;

    const xs = points.map((_, i) => (i / Math.max(points.length - 1, 1)) * W);
    const ys = equities.map((e) => H - PAD_Y - ((e - lo) / range) * (H - 2 * PAD_Y));

    const cmds: string[] = [];
    for (let i = 0; i < xs.length; i++) {
      cmds.push(`${i === 0 ? 'M' : 'L'}${xs[i]?.toFixed(2)} ${ys[i]?.toFixed(2)}`);
    }

    const baselineY = H - PAD_Y - ((startingEquity - lo) / range) * (H - 2 * PAD_Y);
    const finalY = ys.at(-1) ?? baselineY;

    return {
      path: cmds.join(' '),
      minY: lo,
      maxY: hi,
      isUp: finalY < baselineY, // SVG: lower y = higher equity
      baselineY,
    };
  }, [points, startingEquity]);

  const strokeColor = isUp ? '#0F7B5F' : '#B12A2A';
  const fillColor = isUp ? '#0F7B5F' : '#B12A2A';

  return (
    <div className={className} style={{ height }}>
      <svg
        viewBox="0 0 1000 400"
        preserveAspectRatio="none"
        className="w-full h-full"
        role="img"
        aria-label="Equity curve"
      >
        {/* Starting-equity baseline */}
        <line
          x1={0}
          x2={1000}
          y1={baselineY}
          y2={baselineY}
          stroke="#6B7280"
          strokeWidth={1}
          strokeDasharray="6 6"
          vectorEffect="non-scaling-stroke"
        />
        {/* Fill under the curve */}
        {points.length > 1 && (
          <path
            d={`${path} L1000 400 L0 400 Z`}
            fill={fillColor}
            opacity={0.08}
            vectorEffect="non-scaling-stroke"
          />
        )}
        {/* The line itself */}
        <path
          d={path}
          fill="none"
          stroke={strokeColor}
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <div className="flex justify-between text-xs text-ink-subtle mt-1 nums px-1">
        <span>${minY.toLocaleString('en-US', { maximumFractionDigits: 0 })}</span>
        <span>${maxY.toLocaleString('en-US', { maximumFractionDigits: 0 })}</span>
      </div>
    </div>
  );
}
