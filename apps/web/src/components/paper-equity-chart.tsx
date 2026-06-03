'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

export type PaperEquityChartPoint = {
  at: string;
  equity: number;
};

type Props = {
  points: PaperEquityChartPoint[];
  /** Starting equity, drawn as the dashed zero-return baseline. */
  baseline: number;
  height?: number;
};

const PAD = { top: 18, right: 16, bottom: 30, left: 64 };

const RANGES = [
  { key: '1D', days: 1 },
  { key: '1W', days: 7 },
  { key: '1M', days: 30 },
  { key: '3M', days: 91 },
  { key: 'ALL', days: Infinity },
] as const;
type RangeKey = (typeof RANGES)[number]['key'];

/**
 * Single-series paper-account equity curve (in dollars), with the starting
 * equity drawn as a dashed baseline so gains/losses read at a glance. Scrub +
 * zoom in the style of the Apple Stocks app: a tracking readout (equity +
 * return vs. the baseline), a gliding crosshair with on-axis value/date pills,
 * and a time-range selector. PAPER SIMULATION.
 */
export function PaperEquityChart({ points, baseline, height = 280 }: Props) {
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

  const { visible, availRanges } = useMemo(() => {
    if (points.length === 0) return { visible: [] as PaperEquityChartPoint[], availRanges: ['ALL'] as RangeKey[] };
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
    const all = [baseline, ...equities];
    const lo0 = Math.min(...all);
    const hi0 = Math.max(...all);
    const pad = Math.max((hi0 - lo0) * 0.1, Math.abs(baseline) * 0.002, 1);
    const lo = lo0 - pad;
    const hi = hi0 + pad;
    const span = hi - lo || 1;

    const xs = visible.map((_, i) => PAD.left + (i / Math.max(visible.length - 1, 1)) * innerW);
    const y = (v: number) => PAD.top + innerH - ((v - lo) / span) * innerH;
    const ys = equities.map(y);

    const path = ys.map((yi, i) => `${i === 0 ? 'M' : 'L'}${xs[i]!.toFixed(2)} ${yi.toFixed(2)}`).join(' ');
    const areaPath = `${path} L${xs.at(-1)!.toFixed(2)} ${(PAD.top + innerH).toFixed(2)} L${xs[0]!.toFixed(2)} ${(PAD.top + innerH).toFixed(2)} Z`;

    const tickCount = 4;
    const ticks = Array.from({ length: tickCount + 1 }, (_, i) => {
      const v = lo + (i / tickCount) * span;
      return { value: v, y: y(v) };
    });

    const dateIdxs = [0, Math.floor((visible.length - 1) / 2), visible.length - 1].filter(
      (v, i, a) => a.indexOf(v) === i,
    );
    const dateTicks = dateIdxs.map((i) => ({ label: formatDateShort(visible[i]!.at), x: xs[i]! }));

    const isUp = (equities.at(-1) ?? baseline) >= baseline;

    return { path, areaPath, xs, ys, ticks, dateTicks, baselineY: y(baseline), isUp };
  }, [visible, baseline, innerW, innerH]);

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

  if (points.length === 0 || !geo) {
    return <p className="text-sm text-ink-muted">No fills yet, place an order to start the curve.</p>;
  }

  const stroke = geo.isUp ? 'rgb(var(--success))' : 'rgb(var(--danger))';
  const activeIdx = hoverIdx ?? visible.length - 1;
  const activePt = visible[activeIdx]!;
  const value = activePt.equity;
  const ret = baseline > 0 ? (value - baseline) / baseline : 0;
  const positive = value - baseline >= 0;
  const cx = geo.xs[activeIdx]!;
  const cy = geo.ys[activeIdx]!;

  return (
    <div className="select-none">
      <div className="mb-3 flex items-end justify-between gap-4 px-1">
        <div>
          <p className="nums text-2xl font-semibold leading-none text-ink">
            {value.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })}
          </p>
          <p className={'nums mt-1.5 text-sm ' + (positive ? 'text-success' : 'text-danger')}>
            {positive ? '+' : ''}
            {(ret * 100).toFixed(2)}%{' '}
            <span className="text-ink-subtle">
              {hoverIdx !== null ? formatDateLong(activePt.at) : 'vs. starting equity'}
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
                  (r === range ? 'bg-ink text-canvas' : 'text-ink-subtle hover:bg-ink/[0.06] hover:text-ink')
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
          aria-label="Paper account equity over time"
        >
          <defs>
            <linearGradient id="paper-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" style={{ stopColor: stroke }} stopOpacity="0.16" />
              <stop offset="100%" style={{ stopColor: stroke }} stopOpacity="0" />
            </linearGradient>
          </defs>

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

          <line
            x1={PAD.left}
            x2={W - PAD.right}
            y1={geo.baselineY}
            y2={geo.baselineY}
            className="stroke-ink/25"
            strokeDasharray="4 4"
            vectorEffect="non-scaling-stroke"
          />

          <g key={range} className="chart-in">
            <path d={geo.areaPath} fill="url(#paper-fill)" />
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
                <rect x={-32} y={4} width={64} height={17} rx={2} className="fill-ink" />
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

          {hoverIdx !== null && (
            <g style={{ transform: `translate(${cx}px, ${cy}px)`, transition: 'transform 90ms linear' }}>
              <circle r={9} style={{ fill: stroke }} opacity={0.18} />
              <circle
                r={4}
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
