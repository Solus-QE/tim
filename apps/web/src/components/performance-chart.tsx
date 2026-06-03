'use client';

import { useMemo, useRef, useState, useCallback, useEffect } from 'react';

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
  className?: string;
};

const PAD = { top: 16, right: 16, bottom: 28, left: 56 };

/**
 * Interactive equity curve.
 *
 * Rendered in SVG at a fixed userspace (1000×400) and scaled via the parent's
 * width; we draw at native pixel density rather than relying on the SVG's
 * scaling so the hairlines stay crisp. Mouse / touch tracking finds the
 * nearest x-data point and shows a crosshair + tooltip without re-rendering
 * the curve — the curve path and gridlines are memoized; only the overlay
 * layer updates per pointer move.
 */
export function PerformanceChart({
  points,
  startingEquity,
  height = 320,
  className,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(800);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  // Track parent width so the SVG actually scales properly (and the tooltip
  // positions in real pixels, not viewBox units).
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

  const { path, areaPath, xs, ys, ticks, dateTicks, baselineY, isUp } = useMemo(() => {
    if (points.length === 0) {
      return {
        path: '',
        areaPath: '',
        xs: [],
        ys: [],
        ticks: [],
        dateTicks: [],
        baselineY: PAD.top + innerH / 2,
        isUp: true,
      };
    }

    const equities = points.map((p) => p.equity);
    const dataLo = Math.min(startingEquity, ...equities);
    const dataHi = Math.max(startingEquity, ...equities);
    // Pad the y range slightly so the curve doesn't kiss the edges.
    const pad = Math.max((dataHi - dataLo) * 0.08, 1);
    const lo = dataLo - pad;
    const hi = dataHi + pad;
    const range = hi - lo || 1;

    const xs = points.map((_, i) =>
      PAD.left + (i / Math.max(points.length - 1, 1)) * innerW,
    );
    const ys = equities.map((e) => PAD.top + innerH - ((e - lo) / range) * innerH);

    const cmds: string[] = [];
    for (let i = 0; i < xs.length; i++) {
      cmds.push(`${i === 0 ? 'M' : 'L'}${xs[i]!.toFixed(2)} ${ys[i]!.toFixed(2)}`);
    }
    const path = cmds.join(' ');
    const areaPath = `${path} L${xs.at(-1)!.toFixed(2)} ${(PAD.top + innerH).toFixed(2)} L${xs[0]!.toFixed(2)} ${(PAD.top + innerH).toFixed(2)} Z`;

    const baselineY = PAD.top + innerH - ((startingEquity - lo) / range) * innerH;

    // Y-axis tick values — 4 evenly-spaced inside the data range.
    const tickCount = 4;
    const ticks = Array.from({ length: tickCount + 1 }, (_, i) => {
      const v = lo + (i / tickCount) * range;
      const y = PAD.top + innerH - (i / tickCount) * innerH;
      return { value: v, y };
    });

    // X-axis date ticks — start, middle, end.
    const dateIdxs = [
      0,
      Math.floor((points.length - 1) / 2),
      points.length - 1,
    ].filter((v, i, a) => a.indexOf(v) === i);
    const dateTicks = dateIdxs.map((i) => ({
      label: formatDateShort(points[i]!.at),
      x: xs[i]!,
    }));

    const isUp = (equities.at(-1) ?? startingEquity) >= startingEquity;

    return { path, areaPath, xs, ys, ticks, dateTicks, baselineY, isUp };
  }, [points, startingEquity, innerW, innerH]);

  // Pointer tracking — find nearest x.
  const onMove = useCallback(
    (clientX: number) => {
      if (!containerRef.current || xs.length === 0) return;
      const rect = containerRef.current.getBoundingClientRect();
      const px = clientX - rect.left;
      // Map px from container pixels to SVG user-space x (the viewBox is W).
      const userX = (px / rect.width) * W;
      // Binary search for nearest point.
      let lo = 0;
      let hi = xs.length - 1;
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if (xs[mid]! < userX) lo = mid;
        else hi = mid;
      }
      const idx =
        userX - xs[lo]! < xs[hi]! - userX ? lo : hi;
      setHoverIdx(idx);
    },
    [xs, W],
  );

  // Theme-aware via CSS vars (set through `style`, since SVG presentation
  // attributes don't parse var()). Direction stays color-coded.
  const stroke = isUp ? 'rgb(var(--success))' : 'rgb(var(--danger))';
  const tooltip = hoverIdx !== null ? buildTooltip(points[hoverIdx]!, startingEquity) : null;

  return (
    <div
      ref={containerRef}
      className={(className ?? '') + ' relative select-none'}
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
        aria-label="Equity curve"
      >
        <defs>
          <linearGradient id="equity-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" style={{ stopColor: stroke }} stopOpacity="0.2" />
            <stop offset="100%" style={{ stopColor: stroke }} stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Gridlines + y-axis labels */}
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

        {/* Baseline (starting equity) */}
        <line
          x1={PAD.left}
          x2={W - PAD.right}
          y1={baselineY}
          y2={baselineY}
          className="stroke-ink/25"
          strokeDasharray="4 4"
          vectorEffect="non-scaling-stroke"
        />

        {/* Area + curve */}
        {points.length > 1 && (
          <>
            <path d={areaPath} fill="url(#equity-fill)" />
            <path
              d={path}
              fill="none"
              style={{ stroke }}
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          </>
        )}

        {/* X-axis date labels */}
        {dateTicks.map((t, i) => (
          <text
            key={i}
            x={t.x}
            y={H - 8}
            textAnchor={i === 0 ? 'start' : i === dateTicks.length - 1 ? 'end' : 'middle'}
            className="fill-ink-subtle"
            style={{ fontSize: 11, fontFamily: 'var(--font-mono)' }}
          >
            {t.label}
          </text>
        ))}

        {/* Hover overlay — crosshair + dot */}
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
              r={4}
              style={{ fill: stroke }}
              className="stroke-canvas"
              strokeWidth={2}
              vectorEffect="non-scaling-stroke"
            />
          </g>
        )}
      </svg>

      {/* HTML tooltip layer — positioned in container pixel space. */}
      {tooltip && hoverIdx !== null && (
        <Tooltip
          containerWidth={width || W}
          ratio={xs[hoverIdx]! / W}
          date={tooltip.date}
          equity={tooltip.equity}
          delta={tooltip.delta}
          deltaPct={tooltip.deltaPct}
        />
      )}
    </div>
  );
}

function Tooltip({
  containerWidth,
  ratio,
  date,
  equity,
  delta,
  deltaPct,
}: {
  containerWidth: number;
  ratio: number;
  date: string;
  equity: number;
  delta: number;
  deltaPct: number;
}) {
  const x = ratio * containerWidth;
  // Anchor the tooltip near the cursor, flipping sides near edges.
  const W = 160;
  const flip = x > containerWidth - W - 16;
  const left = flip ? Math.max(8, x - W - 12) : Math.min(containerWidth - W - 8, x + 12);
  const positive = delta >= 0;
  return (
    <div
      className="pointer-events-none absolute top-3 z-10 rounded-xl border border-line bg-canvas-card/95 shadow-soft backdrop-blur-sm px-3 py-2 text-xs"
      style={{ left, width: W }}
    >
      <p className="text-ink-subtle text-[10px] uppercase tracking-[0.15em] font-medium">
        {date}
      </p>
      <p className="mt-1 nums font-semibold text-ink text-sm">
        ${equity.toLocaleString(undefined, { maximumFractionDigits: 0 })}
      </p>
      <p
        className={'mt-0.5 nums text-[11px] ' + (positive ? 'text-success' : 'text-danger')}
      >
        {positive ? '+' : ''}
        {delta.toLocaleString(undefined, { maximumFractionDigits: 0 })} ·{' '}
        {positive ? '+' : ''}
        {(deltaPct * 100).toFixed(2)}%
      </p>
    </div>
  );
}

function buildTooltip(p: EquityPoint, startingEquity: number) {
  const delta = p.equity - startingEquity;
  const deltaPct = startingEquity > 0 ? delta / startingEquity : 0;
  return {
    date: formatDateLong(p.at),
    equity: p.equity,
    delta,
    deltaPct,
  };
}

function formatDateShort(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function formatDateLong(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatCompactUsd(v: number): string {
  if (Math.abs(v) >= 1_000_000) return `$${(v / 1_000_000).toFixed(1)}M`;
  if (Math.abs(v) >= 1_000) return `$${(v / 1_000).toFixed(0)}K`;
  return `$${Math.round(v)}`;
}
