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

const PAD = { top: 18, right: 16, bottom: 30, left: 56 };

const RANGES = [
  { key: '1M', days: 30 },
  { key: '3M', days: 91 },
  { key: '6M', days: 182 },
  { key: '1Y', days: 365 },
  { key: 'ALL', days: Infinity },
] as const;
type RangeKey = (typeof RANGES)[number]['key'];

/**
 * Interactive equity curve, scrub + zoom in the style of the Apple Stocks app.
 *
 * Drawn in SVG whose viewBox width is kept equal to the rendered pixel width
 * (via ResizeObserver) so the 1:1 scale keeps hairlines and text crisp under
 * `preserveAspectRatio="none"`. Scrubbing (mouse or touch) snaps to the nearest
 * data index; the crosshair, marker, and on-axis pills glide between snaps with
 * a CSS transform transition. A time-range selector zooms the visible window
 * and re-fits the axes, replaying a short fade. The curve geometry is memoized;
 * only the overlay updates per pointer move.
 */
export function PerformanceChart({
  points,
  startingEquity,
  height = 340,
  className,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const plotRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(800);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [range, setRange] = useState<RangeKey>('ALL');

  useEffect(() => {
    if (!plotRef.current) return;
    const el = plotRef.current;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (w && w !== width) setWidth(w);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [width]);

  // Which ranges the data actually spans (always at least ALL), plus the
  // points inside the selected window.
  const { visible, availRanges } = useMemo(() => {
    if (points.length === 0) return { visible: [] as EquityPoint[], availRanges: ['ALL'] as RangeKey[] };
    const lastT = new Date(points.at(-1)!.at).getTime();
    const firstT = new Date(points[0]!.at).getTime();
    const spanDays = (lastT - firstT) / 86_400_000;

    const avail: RangeKey[] = [];
    for (const r of RANGES) {
      if (r.key === 'ALL') continue;
      if (spanDays > r.days) {
        const cutoff = lastT - r.days * 86_400_000;
        if (points.filter((p) => new Date(p.at).getTime() >= cutoff).length >= 2) avail.push(r.key);
      }
    }
    avail.push('ALL');

    const sel = RANGES.find((r) => r.key === range) ?? RANGES.at(-1)!;
    let vis = points;
    if (sel.key !== 'ALL') {
      const cutoff = lastT - sel.days * 86_400_000;
      const w = points.filter((p) => new Date(p.at).getTime() >= cutoff);
      if (w.length >= 2) vis = w;
    }
    return { visible: vis, availRanges: avail };
  }, [points, range]);

  const W = Math.max(width, 320);
  const H = height;
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;

  const geo = useMemo(() => {
    if (visible.length === 0) return null;
    const equities = visible.map((p) => p.equity);
    const includeStart = range === 'ALL';
    const dataLo = Math.min(...equities, includeStart ? startingEquity : Infinity);
    const dataHi = Math.max(...equities, includeStart ? startingEquity : -Infinity);
    const pad = Math.max((dataHi - dataLo) * 0.1, 1);
    const lo = dataLo - pad;
    const hi = dataHi + pad;
    const span = hi - lo || 1;

    const xs = visible.map((_, i) => PAD.left + (i / Math.max(visible.length - 1, 1)) * innerW);
    const ys = equities.map((e) => PAD.top + innerH - ((e - lo) / span) * innerH);

    const cmds: string[] = [];
    for (let i = 0; i < xs.length; i++) {
      cmds.push(`${i === 0 ? 'M' : 'L'}${xs[i]!.toFixed(2)} ${ys[i]!.toFixed(2)}`);
    }
    const path = cmds.join(' ');
    const areaPath = `${path} L${xs.at(-1)!.toFixed(2)} ${(PAD.top + innerH).toFixed(2)} L${xs[0]!.toFixed(2)} ${(PAD.top + innerH).toFixed(2)} Z`;

    const baselineInRange = startingEquity >= lo && startingEquity <= hi;
    const baselineY = PAD.top + innerH - ((startingEquity - lo) / span) * innerH;

    const tickCount = 4;
    const ticks = Array.from({ length: tickCount + 1 }, (_, i) => ({
      value: lo + (i / tickCount) * span,
      y: PAD.top + innerH - (i / tickCount) * innerH,
    }));

    const dateIdxs = [0, Math.floor((visible.length - 1) / 2), visible.length - 1].filter(
      (v, i, a) => a.indexOf(v) === i,
    );
    const dateTicks = dateIdxs.map((i) => ({ label: formatDateShort(visible[i]!.at), x: xs[i]! }));

    const isUp = (equities.at(-1) ?? startingEquity) >= (visible[0]?.equity ?? startingEquity);

    return { path, areaPath, xs, ys, ticks, dateTicks, baselineY, baselineInRange, isUp, lo, span };
  }, [visible, range, startingEquity, innerW, innerH]);

  const onMove = useCallback(
    (clientX: number) => {
      if (!plotRef.current || !geo || geo.xs.length === 0) return;
      const rect = plotRef.current.getBoundingClientRect();
      const userX = ((clientX - rect.left) / rect.width) * W;
      let lo = 0;
      let hi = geo.xs.length - 1;
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if (geo.xs[mid]! < userX) lo = mid;
        else hi = mid;
      }
      setHoverIdx(userX - geo.xs[lo]! < geo.xs[hi]! - userX ? lo : hi);
    },
    [geo, W],
  );

  if (!geo || visible.length === 0) {
    return <p className="py-12 text-center text-sm text-ink-muted">No trades yet.</p>;
  }

  const stroke = geo.isUp ? 'rgb(var(--success))' : 'rgb(var(--danger))';

  // Readout: the scrubbed point when hovering, else the latest. Change is
  // measured from the open of the visible window (the Apple Stocks convention).
  const activeIdx = hoverIdx ?? visible.length - 1;
  const activePt = visible[activeIdx]!;
  const periodOpen = visible[0]!.equity;
  const value = activePt.equity;
  const delta = value - periodOpen;
  const deltaPct = periodOpen > 0 ? delta / periodOpen : 0;
  const positive = delta >= 0;
  const cx = geo.xs[activeIdx]!;
  const cy = geo.ys[activeIdx]!;

  return (
    <div ref={containerRef} className={(className ?? '') + ' select-none'}>
      {/* Apple-style tracking readout + range selector */}
      <div className="mb-3 flex items-end justify-between gap-4 px-1">
        <div>
          <p className="nums text-2xl font-semibold leading-none text-ink">
            ${value.toLocaleString(undefined, { maximumFractionDigits: 0 })}
          </p>
          <p className={'nums mt-1.5 text-sm ' + (positive ? 'text-success' : 'text-danger')}>
            {positive ? '+' : ''}
            {delta.toLocaleString(undefined, { maximumFractionDigits: 0 })}{' '}
            <span className="text-ink-subtle">
              ({positive ? '+' : ''}
              {(deltaPct * 100).toFixed(2)}%)
            </span>{' '}
            <span className="text-ink-subtle">
              {hoverIdx !== null ? formatDateLong(activePt.at) : range === 'ALL' ? 'all time' : `past ${range.toLowerCase()}`}
            </span>
          </p>
        </div>
        {availRanges.length > 1 && (
          <div className="flex items-center gap-1" role="tablist" aria-label="Time range">
            {availRanges.map((r) => (
              <button
                key={r}
                type="button"
                role="tab"
                aria-selected={r === range}
                onClick={() => {
                  setRange(r);
                  setHoverIdx(null);
                }}
                className={
                  'rounded-sm px-2.5 py-1 text-[12px] font-semibold tabular-nums transition-colors ' +
                  (r === range
                    ? 'bg-ink text-canvas'
                    : 'text-ink-subtle hover:bg-ink/[0.06] hover:text-ink')
                }
              >
                {r}
              </button>
            ))}
          </div>
        )}
      </div>

      <div
        ref={plotRef}
        className="relative"
        style={{ height: H, touchAction: 'none' }}
        onMouseMove={(e) => onMove(e.clientX)}
        onMouseLeave={() => setHoverIdx(null)}
        onTouchStart={(e) => {
          const t = e.touches[0];
          if (t) onMove(t.clientX);
        }}
        onTouchMove={(e) => {
          const t = e.touches[0];
          if (t) onMove(t.clientX);
        }}
        onTouchEnd={() => setHoverIdx(null)}
      >
        <svg
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          className="block h-full w-full"
          role="img"
          aria-label="Equity curve"
        >
          <defs>
            <linearGradient id="equity-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" style={{ stopColor: stroke }} stopOpacity="0.18" />
              <stop offset="100%" style={{ stopColor: stroke }} stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Gridlines + y-axis labels */}
          {geo.ticks.map((t, i) => (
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

          {/* Baseline (starting equity), only when it sits inside the window */}
          {geo.baselineInRange && (
            <line
              x1={PAD.left}
              x2={W - PAD.right}
              y1={geo.baselineY}
              y2={geo.baselineY}
              className="stroke-ink/25"
              strokeDasharray="4 4"
              vectorEffect="non-scaling-stroke"
            />
          )}

          {/* Area + curve, re-faded on range change via the key */}
          <g key={range} className="chart-in">
            <path d={geo.areaPath} fill="url(#equity-fill)" />
            <path
              d={geo.path}
              fill="none"
              style={{ stroke }}
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          </g>

          {/* X-axis date labels */}
          {geo.dateTicks.map((t, i) => (
            <text
              key={i}
              x={t.x}
              y={H - 9}
              textAnchor={i === 0 ? 'start' : i === geo.dateTicks.length - 1 ? 'end' : 'middle'}
              className="fill-ink-subtle"
              style={{ fontSize: 11, fontFamily: 'var(--font-mono)' }}
            >
              {t.label}
            </text>
          ))}

          {/* Scrub overlay: horizontal guide + value pill (glides on y) */}
          {hoverIdx !== null && (
            <g style={{ transform: `translateY(${cy}px)`, transition: 'transform 90ms linear' }}>
              <line
                x1={PAD.left}
                x2={W - PAD.right}
                y1={0}
                y2={0}
                className="stroke-ink/20"
                strokeDasharray="3 3"
                vectorEffect="non-scaling-stroke"
              />
              <g style={{ transform: `translateX(${PAD.left}px)` }}>
                <rect x={-PAD.left} y={-9} width={PAD.left - 4} height={18} rx={2} className="fill-ink" />
                <text
                  x={-6}
                  y={4}
                  textAnchor="end"
                  className="fill-canvas"
                  style={{ fontSize: 11, fontFamily: 'var(--font-mono)' }}
                >
                  {formatCompactUsd(value)}
                </text>
              </g>
            </g>
          )}

          {/* Scrub overlay: vertical crosshair + date pill (glides on x) */}
          {hoverIdx !== null && (
            <g style={{ transform: `translateX(${cx}px)`, transition: 'transform 90ms linear' }}>
              <line
                x1={0}
                x2={0}
                y1={PAD.top}
                y2={PAD.top + innerH}
                className="stroke-ink/35"
                vectorEffect="non-scaling-stroke"
              />
              <g style={{ transform: `translateY(${PAD.top + innerH}px)` }}>
                <rect x={-30} y={4} width={60} height={17} rx={2} className="fill-ink" />
                <text
                  x={0}
                  y={16}
                  textAnchor="middle"
                  className="fill-canvas"
                  style={{ fontSize: 10, fontFamily: 'var(--font-mono)' }}
                >
                  {formatDateShort(activePt.at)}
                </text>
              </g>
            </g>
          )}

          {/* Marker dot (glides on x and y) */}
          {hoverIdx !== null && (
            <g style={{ transform: `translate(${cx}px, ${cy}px)`, transition: 'transform 90ms linear' }}>
              <circle r={9} style={{ fill: stroke }} opacity={0.18} />
              <circle
                r={4.5}
                style={{ fill: stroke }}
                className="stroke-canvas"
                strokeWidth={2.5}
                vectorEffect="non-scaling-stroke"
              />
            </g>
          )}
        </svg>
      </div>
    </div>
  );
}

function formatDateShort(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function formatDateLong(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatCompactUsd(v: number): string {
  if (Math.abs(v) >= 1_000_000) return `$${(v / 1_000_000).toFixed(1)}M`;
  if (Math.abs(v) >= 1_000) return `$${(v / 1_000).toFixed(0)}K`;
  return `$${Math.round(v)}`;
}
