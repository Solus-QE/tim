'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { monotonePath } from '@/lib/chart-path';
import { useRafCallback } from '@/lib/use-raf-callback';

export type ScrubPoint = {
  /** ISO timestamp. */
  at: string;
  /** Equity in USD at that point. */
  equity: number;
};

export type RangeDef = { key: string; days: number };

type Props = {
  points: ScrubPoint[];
  /** Starting equity / zero-return reference. */
  baseline: number;
  /** Time windows offered in the selector, longest last. */
  ranges: RangeDef[];
  /** What the header change is measured against. */
  changeBasis: 'window-open' | 'baseline';
  /** Header change format: dollars-and-percent, or percent only. */
  deltaMode: 'absolute' | 'percent';
  /** Sub-label shown next to the change when not scrubbing. */
  restingSubtitle: (range: string, hasWindow: boolean) => string;
  /** Sub-label shown next to the change while scrubbing a point. */
  hoverSubtitle: (pt: ScrubPoint) => string;
  /** Draw the baseline always (paper) or only when it sits inside the window. */
  showBaselineAlways: boolean;
  height?: number;
  emptyMessage: string;
  ariaLabel: string;
  className?: string;
};

// No persistent y-axis: the scale is implied by floating high/low marks, the
// Apple Stocks way. The left gutter only needs room for the low mark to breathe.
const PAD = { top: 26, right: 14, bottom: 26, left: 14 };

/**
 * Interactive equity curve in the language of the Apple Stocks app, translated
 * to the desktop. The chart is deliberately uncluttered — a single smoothed
 * line, a whisper of fill, no gridlines, no y-axis column — so it reads like a
 * premium market dashboard rather than a trader's terminal. Scale is implied by
 * two floating high/low marks.
 *
 * The three Stocks interactions, mapped from touch to a pointer:
 *   - "touch and hold to read a value" -> hover to scrub. A thin crosshair and
 *     a haloed dot glide to the nearest data point; the header value + change
 *     re-read live.
 *   - "two fingers to compare change over time" -> click-drag a span. A shaded
 *     band marks the selection, both endpoints get a dot + date, and the header
 *     reads the change *across the span* (not from the window open).
 *   - "swipe between periods" -> the time-range selector zooms the window and
 *     re-fits the axes (and replays the draw-in).
 * Keyboard: focus the chart and use ←/→ to scrub (Shift = jump), Home/End for
 * the ends, Esc to clear — so it isn't mouse-only.
 *
 * The line is a monotone cubic spline (passes through every real point, no
 * overshoot) and draws itself in on mount and on every range change. Drawn in
 * SVG whose viewBox is kept 1:1 with the rendered pixel box (via ResizeObserver)
 * so strokes and text stay crisp under `preserveAspectRatio="none"`. Geometry is
 * memoized; only the overlay layer updates per pointer move.
 */
export function EquityScrubChart({
  points,
  baseline,
  ranges,
  changeBasis,
  deltaMode,
  restingSubtitle,
  hoverSubtitle,
  showBaselineAlways,
  height = 320,
  emptyMessage,
  ariaLabel,
  className,
}: Props) {
  const plotRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(800);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  // Drag-to-compare: anchor index of the in-progress span selection.
  const [selStart, setSelStart] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const allKey = ranges.at(-1)!.key;
  const [range, setRange] = useState<string>(allKey);

  useEffect(() => {
    if (!plotRef.current) return;
    const el = plotRef.current;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (w && Math.abs(w - width) > 0.5) setWidth(w);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [width]);

  // Which ranges the data actually spans (always at least ALL), plus the
  // points inside the selected window.
  const { visible, availRanges } = useMemo(() => {
    if (points.length === 0) return { visible: [] as ScrubPoint[], availRanges: [allKey] };
    const lastT = new Date(points.at(-1)!.at).getTime();
    const firstT = new Date(points[0]!.at).getTime();
    const spanDays = (lastT - firstT) / 86_400_000;

    const avail: string[] = [];
    for (const r of ranges) {
      if (r.key === allKey) continue;
      if (spanDays > r.days) {
        const cutoff = lastT - r.days * 86_400_000;
        if (points.filter((p) => new Date(p.at).getTime() >= cutoff).length >= 2) avail.push(r.key);
      }
    }
    avail.push(allKey);

    const sel = ranges.find((r) => r.key === range) ?? ranges.at(-1)!;
    let vis = points;
    if (sel.key !== allKey) {
      const cutoff = lastT - sel.days * 86_400_000;
      const w = points.filter((p) => new Date(p.at).getTime() >= cutoff);
      if (w.length >= 2) vis = w;
    }
    return { visible: vis, availRanges: avail };
  }, [points, range, ranges, allKey]);

  // A selected tab can fall out of availability when the data changes under it
  // (e.g. a fresh paper account loses its 1W window). Snap back to ALL so the
  // header/selection never reference a window that isn't drawn.
  useEffect(() => {
    if (!availRanges.includes(range)) setRange(allKey);
  }, [availRanges, range, allKey]);

  const W = Math.max(width, 320);
  const H = height;
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;

  const isAll = range === allKey;

  const geo = useMemo(() => {
    if (visible.length === 0) return null;
    const equities = visible.map((p) => p.equity);
    // Only fold the baseline into the y-extent when it is genuinely a reference
    // for the whole window (ALL, or paper's always-on baseline).
    const includeBaseline = showBaselineAlways || isAll;
    const dataLo = Math.min(...equities, includeBaseline ? baseline : Infinity);
    const dataHi = Math.max(...equities, includeBaseline ? baseline : -Infinity);
    const pad = Math.max((dataHi - dataLo) * 0.12, Math.abs(baseline) * 0.002, 1);
    const lo = dataLo - pad;
    const hi = dataHi + pad;
    const span = hi - lo || 1;

    const x = (i: number) => PAD.left + (i / Math.max(visible.length - 1, 1)) * innerW;
    const y = (e: number) => PAD.top + innerH - ((e - lo) / span) * innerH;
    const xs = visible.map((_, i) => x(i));
    const ys = equities.map(y);

    const linePath = monotonePath(xs, ys);
    const floorY = PAD.top + innerH;
    const areaPath = `${linePath} L${xs.at(-1)!.toFixed(2)} ${floorY.toFixed(2)} L${xs[0]!.toFixed(2)} ${floorY.toFixed(2)} Z`;

    const showBaseline = showBaselineAlways || (baseline >= lo && baseline <= hi);
    const baselineY = y(baseline);

    // Floating high / low marks (the implied scale).
    let hiIdx = 0;
    let loIdx = 0;
    for (let i = 1; i < equities.length; i++) {
      if (equities[i]! > equities[hiIdx]!) hiIdx = i;
      if (equities[i]! < equities[loIdx]!) loIdx = i;
    }

    // Window span in days drives whether axis labels read as times or dates.
    const spanDays =
      (new Date(visible.at(-1)!.at).getTime() - new Date(visible[0]!.at).getTime()) / 86_400_000;

    const dateIdxs = [0, Math.floor((visible.length - 1) / 2), visible.length - 1].filter(
      (v, i, a) => a.indexOf(v) === i,
    );
    const dateTicks = dateIdxs.map((i) => ({ label: formatTick(visible[i]!.at, spanDays), x: xs[i]! }));

    const colorRef = changeBasis === 'baseline' ? baseline : visible[0]!.equity;
    const isUp = (equities.at(-1) ?? colorRef) >= colorRef;

    return { linePath, areaPath, xs, ys, dateTicks, baselineY, showBaseline, isUp, hiIdx, loIdx, floorY, spanDays };
  }, [visible, isAll, baseline, innerW, innerH, showBaselineAlways, changeBasis]);

  // Pointer x -> nearest data index (binary search; clamps to the ends so a
  // pointer past the edge still resolves). Shared by hover and drag.
  const idxAt = useCallback(
    (clientX: number): number | null => {
      if (!plotRef.current || !geo || geo.xs.length === 0) return null;
      const rect = plotRef.current.getBoundingClientRect();
      const userX = ((clientX - rect.left) / rect.width) * W;
      let lo = 0;
      let hi = geo.xs.length - 1;
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if (geo.xs[mid]! < userX) lo = mid;
        else hi = mid;
      }
      return userX - geo.xs[lo]! < geo.xs[hi]! - userX ? lo : hi;
    },
    [geo, W],
  );

  // Pointer tracking is rAF-coalesced: a fast mouse fires several pointermove
  // events per frame, but we do at most one state update per frame, always at
  // the latest position. Together with the crosshair/dot transitions removed
  // (below), this is what makes the cursor feel glued to the pointer instead of
  // trailing it.
  const { schedule: scheduleMove, cancel: cancelMove } = useRafCallback((clientX: number) => {
    const i = idxAt(clientX);
    if (i !== null) setHoverIdx(i);
  });

  const onKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (!geo) return;
      const last = visible.length - 1;
      const step = e.shiftKey ? Math.max(1, Math.round(visible.length / 20)) : 1;
      switch (e.key) {
        case 'ArrowLeft':
          e.preventDefault();
          setSelStart(null);
          setHoverIdx((p) => Math.max(0, (p ?? last) - step));
          break;
        case 'ArrowRight':
          e.preventDefault();
          setSelStart(null);
          setHoverIdx((p) => Math.min(last, (p ?? last) + step));
          break;
        case 'Home':
          e.preventDefault();
          setSelStart(null);
          setHoverIdx(0);
          break;
        case 'End':
          e.preventDefault();
          setSelStart(null);
          setHoverIdx(last);
          break;
        case 'Escape':
          e.preventDefault();
          setSelStart(null);
          setHoverIdx(null);
          break;
      }
    },
    [geo, visible.length],
  );

  if (!geo || visible.length === 0) {
    return <p className="py-12 text-center text-sm text-ink-muted">{emptyMessage}</p>;
  }

  const stroke = geo.isUp ? 'rgb(var(--success))' : 'rgb(var(--danger))';

  const scrubbing = hoverIdx !== null;
  // Compare mode: an active drag span across two distinct points.
  const comparing =
    dragging && selStart !== null && hoverIdx !== null && selStart !== hoverIdx;
  // Chronological span ends (a = earlier, b = later) so the change reads forward
  // regardless of drag direction.
  const spanA = comparing ? Math.min(selStart!, hoverIdx!) : null;
  const spanB = comparing ? Math.max(selStart!, hoverIdx!) : null;

  // Readout: the compare span when dragging one, else the scrubbed/latest point.
  const activeIdx = hoverIdx ?? visible.length - 1;
  let value: number;
  let ref: number;
  let subtitle: string;
  if (comparing) {
    value = visible[spanB!]!.equity;
    ref = visible[spanA!]!.equity;
    subtitle = `${formatSpan(visible[spanA!]!.at, geo.spanDays)} → ${formatSpan(visible[spanB!]!.at, geo.spanDays)}`;
  } else {
    value = visible[activeIdx]!.equity;
    ref = changeBasis === 'baseline' ? baseline : visible[0]!.equity;
    subtitle = scrubbing ? hoverSubtitle(visible[activeIdx]!) : restingSubtitle(range, !isAll);
  }
  const delta = value - ref;
  const deltaPct = ref !== 0 ? delta / ref : 0;
  const positive = delta >= 0;
  const cx = geo.xs[activeIdx]!;
  const cy = geo.ys[activeIdx]!;

  const changeText =
    deltaMode === 'absolute'
      ? `${positive ? '+' : '−'}${fmtUsd0(Math.abs(delta))} (${positive ? '+' : '−'}${Math.abs(deltaPct * 100).toFixed(2)}%)`
      : `${positive ? '+' : '−'}${Math.abs(deltaPct * 100).toFixed(2)}%`;

  return (
    <div className={(className ?? '') + ' select-none'}>
      {/* Tracking readout + range selector */}
      <div className="mb-3 flex items-end justify-between gap-4 px-0.5">
        <div>
          <p className="nums text-[1.7rem] font-semibold leading-none text-ink">
            {fmtUsd0(value)}
          </p>
          <p className={'nums mt-2 flex items-center gap-1.5 text-sm ' + (positive ? 'text-success' : 'text-danger')}>
            <span aria-hidden className="text-[0.7em] leading-none">{positive ? '▲' : '▼'}</span>
            <span>{changeText}</span>
            <span className="text-ink-subtle">{subtitle}</span>
          </p>
        </div>
        {availRanges.length > 1 && (
          <div className="flex items-center gap-0.5" role="tablist" aria-label="Time range">
            {availRanges.map((r) => (
              <button
                key={r}
                type="button"
                role="tab"
                aria-selected={r === range}
                onClick={() => {
                  setRange(r);
                  setHoverIdx(null);
                  setSelStart(null);
                }}
                className={
                  'rounded-full px-2.5 py-1 text-[12px] font-semibold tabular-nums transition-colors ' +
                  (r === range
                    ? 'bg-ink/[0.07] text-ink'
                    : 'text-ink-subtle hover:text-ink')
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
        className="relative rounded-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-ink/40 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
        style={{ height: H, touchAction: 'none', cursor: dragging ? 'ew-resize' : 'crosshair' }}
        tabIndex={0}
        role="application"
        aria-label={`${ariaLabel}. Hover to read a value, drag to compare two points, arrow keys to step, Escape to clear.`}
        onPointerDown={(e) => {
          if (e.button > 0) return; // ignore right / middle click
          // preventDefault stops text-selection during the drag, but it also
          // suppresses the default focus — so focus explicitly to keep the
          // keyboard path reachable after a click. Pointer capture keeps move
          // events coming even when the cursor leaves the plot mid-drag.
          e.preventDefault();
          plotRef.current?.focus();
          try {
            plotRef.current?.setPointerCapture(e.pointerId);
          } catch {
            /* capture is best-effort */
          }
          const i = idxAt(e.clientX);
          if (i === null) return;
          setHoverIdx(i);
          // Drag-to-compare is a mouse/pen gesture; a touch drag stays a scrub.
          if (e.pointerType !== 'touch') {
            setSelStart(i);
            setDragging(true);
          }
        }}
        onPointerMove={(e) => scheduleMove(e.clientX)}
        onPointerUp={(e) => {
          try {
            plotRef.current?.releasePointerCapture(e.pointerId);
          } catch {
            /* no-op */
          }
          setDragging(false);
          setSelStart(null);
          if (e.pointerType === 'touch') {
            cancelMove();
            setHoverIdx(null);
          }
        }}
        onPointerCancel={() => {
          setDragging(false);
          setSelStart(null);
          cancelMove();
          setHoverIdx(null);
        }}
        onPointerLeave={() => {
          if (!dragging) {
            cancelMove();
            setHoverIdx(null);
          }
        }}
        onKeyDown={onKeyDown}
      >
        <svg
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          className="block h-full w-full"
          role="img"
          aria-label={ariaLabel}
        >
          <defs>
            <linearGradient id={`scrub-fill-${gid(ariaLabel)}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" style={{ stopColor: stroke }} stopOpacity="0.12" />
              <stop offset="100%" style={{ stopColor: stroke }} stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Baseline (starting equity / zero-return reference) */}
          {geo.showBaseline && (
            <line
              x1={PAD.left}
              x2={W - PAD.right}
              y1={geo.baselineY}
              y2={geo.baselineY}
              className="stroke-ink/20"
              strokeDasharray="3 4"
              vectorEffect="non-scaling-stroke"
            />
          )}

          {/* Compare-span band (drag selection). Sits under the curve. */}
          {comparing && (
            <rect
              x={geo.xs[spanA!]!}
              y={PAD.top - 6}
              width={geo.xs[spanB!]! - geo.xs[spanA!]!}
              height={innerH + 6}
              className="fill-ink/[0.05]"
            />
          )}

          {/* Area + curve. Re-keyed by range so the draw-in replays on zoom. */}
          <g key={range}>
            <path
              d={geo.areaPath}
              fill={`url(#scrub-fill-${gid(ariaLabel)})`}
              className="chart-area-in"
            />
            <path
              d={geo.linePath}
              fill="none"
              style={{ stroke }}
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
              pathLength={1}
              className="chart-line-draw"
            />
          </g>

          {/* Floating high / low marks — the implied scale. Faded while active. */}
          <g style={{ opacity: scrubbing ? 0 : 1, transition: 'opacity 120ms ease-out' }}>
            <ExtremeMark
              x={geo.xs[geo.hiIdx]!}
              y={geo.ys[geo.hiIdx]!}
              W={W}
              label={fmtCompactUsd(visible[geo.hiIdx]!.equity)}
              place="above"
            />
            {geo.loIdx !== geo.hiIdx && (
              <ExtremeMark
                x={geo.xs[geo.loIdx]!}
                y={geo.ys[geo.loIdx]!}
                W={W}
                label={fmtCompactUsd(visible[geo.loIdx]!.equity)}
                place="below"
              />
            )}
          </g>

          {/* X-axis date labels (resting) — fade out while scrubbing. */}
          <g style={{ opacity: scrubbing ? 0 : 1, transition: 'opacity 120ms ease-out' }}>
            {geo.dateTicks.map((t, i) => (
              <text
                key={i}
                x={t.x}
                y={H - 8}
                textAnchor={i === 0 ? 'start' : i === geo.dateTicks.length - 1 ? 'end' : 'middle'}
                className="fill-ink-subtle"
                style={{ fontSize: 11, fontFamily: 'var(--font-mono)' }}
              >
                {t.label}
              </text>
            ))}
          </g>

          {/* Compare endpoints: a guide + dot + date under each end. The number
              lives in the header (the clean Stocks idiom). */}
          {comparing ? (
            <>
              <CompareEnd
                x={geo.xs[spanA!]!}
                y={geo.ys[spanA!]!}
                top={PAD.top - 6}
                bottom={geo.floorY}
                labelY={H - 8}
                label={formatTick(visible[spanA!]!.at, geo.spanDays)}
                anchor="start"
                W={W}
                stroke={stroke}
              />
              <CompareEnd
                x={geo.xs[spanB!]!}
                y={geo.ys[spanB!]!}
                top={PAD.top - 6}
                bottom={geo.floorY}
                labelY={H - 8}
                label={formatTick(visible[spanB!]!.at, geo.spanDays)}
                anchor="end"
                W={W}
                stroke={stroke}
              />
            </>
          ) : (
            scrubbing && (
              <>
                <g style={{ transform: `translateX(${cx}px)` }}>
                  <line
                    x1={0}
                    x2={0}
                    y1={PAD.top - 6}
                    y2={PAD.top + innerH}
                    className="stroke-ink/30"
                    vectorEffect="non-scaling-stroke"
                  />
                  <text
                    x={0}
                    y={H - 8}
                    textAnchor="middle"
                    className="fill-ink-muted"
                    style={{ fontSize: 11, fontFamily: 'var(--font-mono)' }}
                  >
                    {formatTick(visible[activeIdx]!.at, geo.spanDays)}
                  </text>
                </g>
                <g style={{ transform: `translate(${cx}px, ${cy}px)` }}>
                  <circle r={9} style={{ fill: stroke }} opacity={0.16} />
                  <circle
                    r={4.5}
                    style={{ fill: stroke }}
                    className="stroke-canvas"
                    strokeWidth={2.5}
                    vectorEffect="non-scaling-stroke"
                  />
                </g>
              </>
            )
          )}
        </svg>
      </div>
    </div>
  );
}

/** A compare-span endpoint: a faint vertical guide, a haloed dot on the curve,
 *  and the endpoint's date pinned to the axis. */
function CompareEnd({
  x,
  y,
  top,
  bottom,
  labelY,
  label,
  anchor,
  W,
  stroke,
}: {
  x: number;
  y: number;
  top: number;
  bottom: number;
  labelY: number;
  label: string;
  anchor: 'start' | 'end';
  W: number;
  stroke: string;
}) {
  // Keep the date label inside the box at the extremes.
  const textAnchor = x < 40 ? 'start' : x > W - 40 ? 'end' : anchor;
  return (
    <g>
      <line x1={x} x2={x} y1={top} y2={bottom} className="stroke-ink/30" vectorEffect="non-scaling-stroke" />
      <circle cx={x} cy={y} r={9} style={{ fill: stroke }} opacity={0.16} />
      <circle
        cx={x}
        cy={y}
        r={4.5}
        style={{ fill: stroke }}
        className="stroke-canvas"
        strokeWidth={2.5}
        vectorEffect="non-scaling-stroke"
      />
      <text
        x={x}
        y={labelY}
        textAnchor={textAnchor}
        className="fill-ink-muted"
        style={{ fontSize: 11, fontFamily: 'var(--font-mono)' }}
      >
        {label}
      </text>
    </g>
  );
}

/** A small floating value mark anchored to a curve point, kept inside the box. */
function ExtremeMark({
  x,
  y,
  W,
  label,
  place,
}: {
  x: number;
  y: number;
  W: number;
  label: string;
  place: 'above' | 'below';
}) {
  const anchor = x < 56 ? 'start' : x > W - 56 ? 'end' : 'middle';
  const dy = place === 'above' ? -9 : 15;
  return (
    <text
      x={x}
      y={y + dy}
      textAnchor={anchor}
      className="fill-ink-subtle"
      style={{ fontSize: 10.5, fontFamily: 'var(--font-mono)' }}
    >
      {label}
    </text>
  );
}

/** Stable, collision-free gradient id from the chart's aria label. */
function gid(s: string): string {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h).toString(36);
}

/** Axis/crosshair tick label, scaled to the visible window: times for an
 *  intraday window, dates for months, month+year once it spans years. */
function formatTick(iso: string, spanDays: number): string {
  const d = new Date(iso);
  if (spanDays <= 2) return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  if (spanDays <= 370) return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  return d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
}

/** Compare-span endpoint label in the header — carries the time for intraday
 *  spans so two same-day points don't read identically. */
function formatSpan(iso: string, spanDays: number): string {
  const d = new Date(iso);
  if (spanDays <= 2) {
    return d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  }
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function fmtUsd0(v: number): string {
  return `$${Math.round(v).toLocaleString('en-US')}`;
}

function fmtCompactUsd(v: number): string {
  if (Math.abs(v) >= 1_000_000) return `$${(v / 1_000_000).toFixed(2)}M`;
  if (Math.abs(v) >= 10_000) return `$${(v / 1_000).toFixed(0)}K`;
  if (Math.abs(v) >= 1_000) return `$${(v / 1_000).toFixed(1)}K`;
  return `$${Math.round(v)}`;
}
