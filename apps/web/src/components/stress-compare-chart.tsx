'use client';

/**
 * Multi-regime overlay chart. Each regime's simulated equity curve is drawn as
 * a percent-return line; the trader's actual recorded curve is the dashed
 * reference. Because regimes run for different numbers of days, the x-axis is
 * *scenario progress* (0 → 100% of each regime's own length), not an absolute
 * day index, so "where does each strategy sit a third of the way through its
 * stress" is a fair read.
 *
 * Interaction mirrors StressChart's idiom so the two feel like one tool:
 *   - hovering the plot drops a crosshair at a progress fraction and shows
 *     every regime's return at that same point, sorted best → worst;
 *   - hovering a legend row emphasizes that line and fades the rest.
 *
 * Renders client-side for the pointer wiring; paths/scales are memoized and
 * only the overlay re-renders per pointer move.
 */

import { useEffect, useMemo, useRef, useState } from 'react';

import { monotonePath } from '@/lib/chart-path';
import { useRafCallback } from '@/lib/use-raf-callback';

export type CompareSeries = {
  regime_id: string;
  name: string;
  flavor: string;
  /** Simulated equity curve (USD), length days+1. */
  equity_curve: number[];
};

type Props = {
  series: CompareSeries[];
  /** Trader's actual recorded equity curve (USD). Drawn dashed for reference. */
  actual: number[] | null;
  startingEquity: number;
};

// Distinct hues that read on the light canvas. Cycles if there are more
// regimes than colors (the curated library is well under this length).
const PALETTE = [
  '#2563eb', // blue
  '#dc2626', // red
  '#16a34a', // green
  '#9333ea', // purple
  '#0d9488', // teal (was orange #ea580c; that hue now belongs to the brand accent)
  '#0891b2', // cyan
  '#ca8a04', // amber
  '#db2777', // pink
];

const H = 280;
const PAD = { top: 16, right: 18, bottom: 28, left: 52 };
const W_DEFAULT = 760;

function colorFor(i: number): string {
  return PALETTE[i % PALETTE.length]!;
}

/** Value of a return-curve at a progress fraction in [0,1], linearly
 *  interpolated over the curve's own index space. */
function valueAtProgress(returns: number[], p: number): number {
  if (returns.length === 0) return 0;
  if (returns.length === 1) return returns[0]!;
  const src = p * (returns.length - 1);
  const a = Math.floor(src);
  const b = Math.min(a + 1, returns.length - 1);
  const t = src - a;
  return returns[a]! * (1 - t) + returns[b]! * t;
}

export function StressCompareChart({ series, actual, startingEquity }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(W_DEFAULT);
  const [hoverP, setHoverP] = useState<number | null>(null);
  const [focused, setFocused] = useState<string | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;
    const el = containerRef.current;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (w && Math.abs(w - width) > 0.5) setWidth(w);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [width]);

  const W = Math.max(width, 320);
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;

  const layout = useMemo(() => {
    // Convert each equity curve to a percent-return curve off the shared start.
    const toReturns = (curve: number[]) =>
      curve.map((v) => (startingEquity > 0 ? v / startingEquity - 1 : 0));

    const seriesReturns = series.map((s) => toReturns(s.equity_curve));
    const actualReturns = actual && actual.length > 0 ? toReturns(actual) : null;

    const allValues: number[] = [0];
    for (const r of seriesReturns) allValues.push(...r);
    if (actualReturns) allValues.push(...actualReturns);

    const lo = Math.min(...allValues);
    const hi = Math.max(...allValues);
    const pad = (hi - lo) * 0.08 || 0.02;
    const yLo = lo - pad;
    const yHi = hi + pad;
    const yRange = yHi - yLo || 1;

    const x = (p: number) => PAD.left + p * innerW;
    const y = (v: number) => PAD.top + innerH - ((v - yLo) / yRange) * innerH;

    const buildPath = (returns: number[]) => {
      const n = returns.length;
      const xsArr = returns.map((_, i) => x(n <= 1 ? 0 : i / (n - 1)));
      const ysArr = returns.map((v) => y(v));
      return monotonePath(xsArr, ysArr);
    };

    const paths = seriesReturns.map((r, i) => ({
      regime_id: series[i]!.regime_id,
      name: series[i]!.name,
      color: colorFor(i),
      d: buildPath(r),
      finalReturn: r.length > 0 ? r[r.length - 1]! : 0,
      returns: r,
    }));

    const actualPath = actualReturns ? buildPath(actualReturns) : null;

    // y ticks as percentages.
    const tickCount = 4;
    const yTicks = Array.from({ length: tickCount + 1 }, (_, i) => {
      const v = yLo + (i / tickCount) * yRange;
      return { v, y: y(v) };
    });

    return { x, y, paths, actualPath, actualReturns, yTicks, zeroY: y(0) };
  }, [series, actual, startingEquity, innerW, innerH]);

  // rAF-coalesced so the crosshair tracks the pointer at one update per frame.
  const { schedule: scheduleMove, cancel: cancelMove } = useRafCallback((clientX: number) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const userX = ((clientX - rect.left) / rect.width) * W;
    setHoverP(Math.min(1, Math.max(0, (userX - PAD.left) / innerW)));
  });

  if (series.length === 0) {
    return (
      <p className="text-sm text-ink-muted py-12 text-center">
        No regimes to compare.
      </p>
    );
  }

  const hoverX = hoverP !== null ? layout.x(hoverP) : 0;
  // Tooltip rows: each regime's return at the hovered progress, best first.
  const hoverRows =
    hoverP !== null
      ? layout.paths
          .map((p) => ({
            regime_id: p.regime_id,
            name: p.name,
            color: p.color,
            value: valueAtProgress(p.returns, hoverP),
          }))
          .sort((a, b) => b.value - a.value)
      : [];

  return (
    <div
      ref={containerRef}
      className="relative select-none"
      onPointerMove={(e) => scheduleMove(e.clientX)}
      onPointerLeave={() => {
        cancelMove();
        setHoverP(null);
      }}
      onPointerCancel={() => {
        cancelMove();
        setHoverP(null);
      }}
      onPointerUp={(e) => {
        if (e.pointerType === 'touch') {
          cancelMove();
          setHoverP(null);
        }
      }}
    >
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        className="w-full h-auto block text-ink"
        role="img"
        aria-label="Comparison of simulated policy returns across market regimes."
      >
        {/* y gridlines + % labels */}
        {layout.yTicks.map((t, i) => (
          <g key={`yt-${i}`}>
            <line
              x1={PAD.left}
              x2={W - PAD.right}
              y1={t.y}
              y2={t.y}
              stroke="currentColor"
              strokeOpacity="0.08"
              vectorEffect="non-scaling-stroke"
            />
            <text
              x={PAD.left - 8}
              y={t.y + 4}
              textAnchor="end"
              fontSize="10"
              className="fill-current"
              opacity="0.45"
              style={{ fontFamily: 'var(--font-mono)' }}
            >
              {t.v >= 0 ? '+' : ''}
              {(t.v * 100).toFixed(0)}%
            </text>
          </g>
        ))}

        {/* zero baseline */}
        <line
          x1={PAD.left}
          x2={W - PAD.right}
          y1={layout.zeroY}
          y2={layout.zeroY}
          stroke="currentColor"
          strokeOpacity="0.28"
          strokeDasharray="3 3"
          vectorEffect="non-scaling-stroke"
        />

        {/* trader actual (dashed reference, behind regime lines) */}
        {layout.actualPath && (
          <path
            d={layout.actualPath}
            fill="none"
            stroke="currentColor"
            strokeOpacity="0.32"
            strokeWidth="1.5"
            strokeDasharray="4 3"
            vectorEffect="non-scaling-stroke"
          />
        )}

        {/* regime lines */}
        {layout.paths.map((p) => {
          const dim = focused !== null && focused !== p.regime_id;
          return (
            <path
              key={p.regime_id}
              d={p.d}
              fill="none"
              stroke={p.color}
              strokeOpacity={dim ? 0.18 : 0.95}
              strokeWidth={focused === p.regime_id ? 2.6 : 1.75}
              strokeLinejoin="round"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          );
        })}

        {/* x-axis progress labels */}
        <text
          x={PAD.left}
          y={H - 8}
          fontSize="10"
          className="fill-current"
          opacity="0.45"
          style={{ fontFamily: 'var(--font-mono)' }}
        >
          start
        </text>
        <text
          x={W - PAD.right}
          y={H - 8}
          fontSize="10"
          textAnchor="end"
          className="fill-current"
          opacity="0.45"
          style={{ fontFamily: 'var(--font-mono)' }}
        >
          end of scenario
        </text>

        {/* hover crosshair + per-line dots */}
        {hoverP !== null && (
          <g>
            <line
              x1={hoverX}
              x2={hoverX}
              y1={PAD.top}
              y2={PAD.top + innerH}
              stroke="currentColor"
              strokeOpacity="0.4"
              strokeDasharray="3 3"
              vectorEffect="non-scaling-stroke"
            />
            {layout.paths.map((p) => {
              const v = valueAtProgress(p.returns, hoverP);
              const dim = focused !== null && focused !== p.regime_id;
              return (
                <circle
                  key={`dot-${p.regime_id}`}
                  cx={hoverX}
                  cy={layout.y(v)}
                  r={3.2}
                  fill={p.color}
                  opacity={dim ? 0.25 : 1}
                  className="stroke-canvas"
                  strokeWidth={1}
                  vectorEffect="non-scaling-stroke"
                />
              );
            })}
          </g>
        )}
      </svg>

      {/* hover tooltip */}
      {hoverP !== null && hoverRows.length > 0 && (
        <CompareTooltip
          containerWidth={width || W}
          ratio={hoverX / W}
          progressPct={Math.round(hoverP * 100)}
          rows={hoverRows}
        />
      )}

      {/* legend, hover to emphasize a line */}
      <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-2">
        {layout.paths.map((p) => {
          const dim = focused !== null && focused !== p.regime_id;
          return (
            <li key={p.regime_id}>
              <button
                type="button"
                onMouseEnter={() => setFocused(p.regime_id)}
                onMouseLeave={() => setFocused(null)}
                onFocus={() => setFocused(p.regime_id)}
                onBlur={() => setFocused(null)}
                className={
                  'group inline-flex items-center gap-2 text-xs transition-opacity ' +
                  (dim ? 'opacity-40' : 'opacity-100')
                }
              >
                <span
                  aria-hidden
                  className="inline-block h-2 w-3 rounded-sm"
                  style={{ background: p.color }}
                />
                <span className="text-ink-muted group-hover:text-ink">{p.name}</span>
                <span
                  className={
                    'nums tabular-nums ' +
                    (p.finalReturn >= 0 ? 'text-success' : 'text-danger')
                  }
                >
                  {p.finalReturn >= 0 ? '+' : ''}
                  {(p.finalReturn * 100).toFixed(1)}%
                </span>
              </button>
            </li>
          );
        })}
        {layout.actualReturns && (
          <li className="inline-flex items-center gap-2 text-xs text-ink-subtle">
            <span
              aria-hidden
              className="inline-block w-3 border-t border-dashed border-ink/40"
            />
            Trader&apos;s actual record
          </li>
        )}
      </ul>
    </div>
  );
}

function CompareTooltip({
  containerWidth,
  ratio,
  progressPct,
  rows,
}: {
  containerWidth: number;
  ratio: number;
  progressPct: number;
  rows: { regime_id: string; name: string; color: string; value: number }[];
}) {
  const x = ratio * containerWidth;
  const TOOLTIP_W = 230;
  const flip = x > containerWidth - TOOLTIP_W - 16;
  const left = flip
    ? Math.max(8, x - TOOLTIP_W - 12)
    : Math.min(containerWidth - TOOLTIP_W - 8, x + 12);

  return (
    <div
      className="pointer-events-none absolute top-3 z-10 rounded-lg border border-line bg-canvas-card/95 backdrop-blur-sm px-3 py-2.5 text-xs shadow-soft"
      style={{ left, width: TOOLTIP_W }}
    >
      <p className="text-ink-subtle text-[10px] uppercase tracking-[0.15em] font-medium">
        {progressPct}% through scenario
      </p>
      <div className="mt-1.5 space-y-1">
        {rows.map((r) => (
          <div key={r.regime_id} className="flex items-baseline justify-between gap-2">
            <span className="flex items-center gap-1.5 min-w-0">
              <span
                aria-hidden
                className="inline-block h-1.5 w-1.5 rounded-full shrink-0"
                style={{ background: r.color }}
              />
              <span className="text-ink-muted truncate">{r.name}</span>
            </span>
            <span
              className={
                'nums tabular-nums shrink-0 ' +
                (r.value >= 0 ? 'text-success' : 'text-danger')
              }
            >
              {r.value >= 0 ? '+' : ''}
              {(r.value * 100).toFixed(1)}%
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
