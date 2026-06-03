'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

export type PaperEquityChartPoint = {
  at: string;
  equity: number;
};

type Props = {
  points: PaperEquityChartPoint[];
  /** Starting equity — drawn as the dashed zero-return baseline. */
  baseline: number;
  height?: number;
};

const PAD = { top: 16, right: 16, bottom: 32, left: 64 };
const LINE = 'rgb(var(--brand))'; // brand indigo, matching the trader series elsewhere

/**
 * Single-series paper-account equity curve (in dollars), with the starting
 * equity drawn as a dashed baseline so gains/losses read at a glance. Equity is
 * a step series (marked at each fill); we connect the points linearly. Crosshair
 * shows equity + return vs. the baseline at the hovered fill. PAPER SIMULATION.
 */
export function PaperEquityChart({ points, baseline, height = 260 }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(800);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;
    const el = containerRef.current;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (w && w !== width) setWidth(w);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [width]);

  const W = Math.max(width, 320);
  const H = height;
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;

  const { path, xs, ys, ticks, dateTicks, baselineY, equities } = useMemo(() => {
    if (points.length === 0) {
      return { path: '', xs: [], ys: [], ticks: [], dateTicks: [], baselineY: PAD.top + innerH / 2, equities: [] };
    }
    const equities = points.map((p) => p.equity);
    const all = [baseline, ...equities];
    const lo = Math.min(...all);
    const hi = Math.max(...all);
    const pad = Math.max((hi - lo) * 0.1, Math.abs(baseline) * 0.002, 1);
    const yLo = lo - pad;
    const yHi = hi + pad;
    const range = yHi - yLo || 1;

    const xs = points.map((_, i) => PAD.left + (i / Math.max(points.length - 1, 1)) * innerW);
    const y = (v: number) => PAD.top + innerH - ((v - yLo) / range) * innerH;
    const ys = equities.map(y);

    const path = ys
      .map((yi, i) => `${i === 0 ? 'M' : 'L'}${xs[i]!.toFixed(2)} ${yi.toFixed(2)}`)
      .join(' ');

    const tickCount = 4;
    const ticks = Array.from({ length: tickCount + 1 }, (_, i) => {
      const v = yLo + (i / tickCount) * range;
      return { value: v, y: y(v) };
    });

    const dateIdxs = [0, Math.floor((points.length - 1) / 2), points.length - 1].filter(
      (v, i, a) => a.indexOf(v) === i,
    );
    const dateTicks = dateIdxs.map((i) => ({ label: formatDateShort(points[i]!.at), x: xs[i]! }));

    return { path, xs, ys, ticks, dateTicks, baselineY: y(baseline), equities };
  }, [points, baseline, innerW, innerH]);

  const onMove = useCallback(
    (clientX: number) => {
      if (!containerRef.current || xs.length === 0) return;
      const rect = containerRef.current.getBoundingClientRect();
      const userX = ((clientX - rect.left) / rect.width) * W;
      let lo = 0;
      let hi = xs.length - 1;
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if (xs[mid]! < userX) lo = mid;
        else hi = mid;
      }
      setHoverIdx(userX - xs[lo]! < xs[hi]! - userX ? lo : hi);
    },
    [xs, W],
  );

  const hovered =
    hoverIdx !== null && points[hoverIdx]
      ? {
          date: formatDateLong(points[hoverIdx]!.at),
          equity: equities[hoverIdx]!,
          ret: baseline > 0 ? (equities[hoverIdx]! - baseline) / baseline : 0,
        }
      : null;

  if (points.length === 0) {
    return <p className="text-sm text-ink-muted">No fills yet — place an order to start the curve.</p>;
  }

  return (
    <div
      ref={containerRef}
      className="relative select-none"
      style={{ height }}
      onMouseMove={(e) => onMove(e.clientX)}
      onMouseLeave={() => setHoverIdx(null)}
      onTouchMove={(e) => {
        const t = e.touches[0];
        if (t) onMove(t.clientX);
      }}
      onTouchEnd={() => setHoverIdx(null)}
    >
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        className="w-full h-full block"
        role="img"
        aria-label="Paper account equity over time"
      >
        {ticks.map((t, i) => (
          <g key={i}>
            <line
              x1={PAD.left}
              x2={W - PAD.right}
              y1={t.y}
              y2={t.y}
              className="stroke-line"
              vectorEffect="non-scaling-stroke"
            />
            <text
              x={PAD.left - 8}
              y={t.y + 4}
              textAnchor="end"
              className="fill-ink-subtle"
              style={{ fontSize: 11, fontFamily: 'var(--font-mono)' }}
            >
              {formatCompactUsd(t.value)}
            </text>
          </g>
        ))}

        {/* Starting-equity baseline (zero return) */}
        <line
          x1={PAD.left}
          x2={W - PAD.right}
          y1={baselineY}
          y2={baselineY}
          className="stroke-ink/25"
          strokeDasharray="4 4"
          vectorEffect="non-scaling-stroke"
        />

        {/* Equity line */}
        <path
          d={path}
          fill="none"
          style={{ stroke: LINE }}
          strokeWidth={2}
          strokeOpacity={0.95}
          strokeLinejoin="round"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />

        {dateTicks.map((t, i) => (
          <text
            key={i}
            x={t.x}
            y={H - 12}
            textAnchor={i === 0 ? 'start' : i === dateTicks.length - 1 ? 'end' : 'middle'}
            className="fill-ink-subtle"
            style={{ fontSize: 11, fontFamily: 'var(--font-mono)' }}
          >
            {t.label}
          </text>
        ))}

        {hoverIdx !== null && xs[hoverIdx] !== undefined && (
          <g>
            <line
              x1={xs[hoverIdx]!}
              x2={xs[hoverIdx]!}
              y1={PAD.top}
              y2={PAD.top + innerH}
              className="stroke-ink/30"
              strokeDasharray="3 3"
              vectorEffect="non-scaling-stroke"
            />
            <circle
              cx={xs[hoverIdx]!}
              cy={ys[hoverIdx]!}
              r={3.5}
              style={{ fill: LINE }}
              className="stroke-canvas"
              strokeWidth={2}
              vectorEffect="non-scaling-stroke"
            />
          </g>
        )}
      </svg>

      {hovered && hoverIdx !== null && (
        <EquityTooltip
          containerWidth={width || W}
          ratio={xs[hoverIdx]! / W}
          date={hovered.date}
          equity={hovered.equity}
          ret={hovered.ret}
        />
      )}
    </div>
  );
}

function EquityTooltip({
  containerWidth,
  ratio,
  date,
  equity,
  ret,
}: {
  containerWidth: number;
  ratio: number;
  date: string;
  equity: number;
  ret: number;
}) {
  const x = ratio * containerWidth;
  const W = 180;
  const flip = x > containerWidth - W - 16;
  const left = flip ? Math.max(8, x - W - 12) : Math.min(containerWidth - W - 8, x + 12);
  return (
    <div
      className="pointer-events-none absolute top-3 z-10 rounded-xl border border-line bg-canvas-card/95 shadow-soft backdrop-blur-sm px-3 py-2 text-xs"
      style={{ left, width: W }}
    >
      <p className="text-ink-subtle text-[10px] uppercase tracking-[0.15em] font-medium">{date}</p>
      <div className="mt-1.5 grid grid-cols-2 gap-x-2 gap-y-0.5">
        <span className="text-ink-subtle text-[11px]">Equity</span>
        <span className="nums text-right text-[12px] font-medium text-ink">
          {equity.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })}
        </span>
        <span className="text-ink-subtle text-[11px]">Return</span>
        <span
          className={
            'nums text-right text-[12px] font-medium ' + (ret >= 0 ? 'text-success' : 'text-danger')
          }
        >
          {ret >= 0 ? '+' : ''}
          {(ret * 100).toFixed(2)}%
        </span>
      </div>
    </div>
  );
}

function formatCompactUsd(v: number): string {
  return v.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    notation: 'compact',
    maximumFractionDigits: 1,
  });
}

function formatDateShort(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function formatDateLong(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}
