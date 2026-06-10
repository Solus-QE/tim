'use client';

/**
 * Single-path stress chart. Two stacked panels:
 *   - Equity panel: simulated policy curve + trader's actual recorded curve
 *     overlaid on the same time axis. Event markers pinned at notable days.
 *   - Drawdown panel: simulated policy's drawdown from peak, in red below zero.
 *
 * Interactive hover: a crosshair spans both panels and snaps to the nearest
 * day-index; a floating HTML tooltip shows simulated equity, actual equity,
 * drawdown, notional, and any events that fired that day. Same hover idiom
 * as PerformanceChart so the two charts feel like one tool.
 *
 * Renders client-side so we can wire up pointer events; the curve paths and
 * gridlines are memoized and the overlay layer is the only thing that
 * re-renders per pointer move.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { monotonePath } from '@/lib/chart-path';
import { useRafCallback } from '@/lib/use-raf-callback';

type Event = {
  day: number;
  kind: string;
  reason: string;
};

type Props = {
  /** Simulated policy equity, length days+1 (includes day 0). */
  simulated: number[];
  /** Trader's actual recorded equity. Rescaled to the sim window. */
  actual: number[] | null;
  /** Per-day drawdown as positive fraction (0 = at peak). */
  drawdown: number[];
  /** Notional exposure each day (USD). */
  notional?: number[];
  events: Event[];
  startingEquity: number;
  /** Whether the path is a tagged historical event. Reserved for future flavor-keyed styling. */
  flavor?: 'historical-calibrated' | 'synthetic' | 'shock' | string;
};

const H_EQUITY = 240;
const H_DD = 80;
const H_GAP = 12;
const H = H_EQUITY + H_GAP + H_DD;
const PAD = { top: 14, right: 16, bottom: 26, left: 60 };
const W_DEFAULT = 760;

const VISIBLE_KINDS = new Set([
  'entry',
  'exit',
  'stop_loss_hit',
  'sit_out_start',
  'sit_out_end',
  'vol_regime_change',
  'annotation',
  'peak_equity',
  'trough_equity',
]);

const EVENT_STYLES: Record<string, { color: string; label: string; name: string }> = {
  entry: { color: 'rgb(34 197 94 / 0.7)', label: '↑', name: 'Entry' },
  exit: { color: 'rgb(100 116 139 / 0.7)', label: '·', name: 'Exit' },
  stop_loss_hit: { color: 'rgb(239 68 68 / 0.85)', label: '×', name: 'Stop hit' },
  sit_out_start: { color: 'rgb(249 115 22 / 0.7)', label: '○', name: 'Sit out' },
  sit_out_end: { color: 'rgb(34 197 94 / 0.5)', label: '○', name: 'Re-engaged' },
  vol_regime_change: { color: 'rgb(168 85 247 / 0.6)', label: '~', name: 'Vol shift' },
  annotation: { color: 'rgb(59 130 246 / 0.85)', label: '◆', name: 'Path event' },
  peak_equity: { color: 'rgb(34 197 94 / 0.9)', label: '▲', name: 'Peak' },
  trough_equity: { color: 'rgb(239 68 68 / 0.9)', label: '▼', name: 'Trough' },
};

export function StressChart({
  simulated,
  actual,
  drawdown,
  notional,
  events,
  startingEquity,
  flavor: _flavor,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(W_DEFAULT);
  const [hoverDay, setHoverDay] = useState<number | null>(null);

  // Responsive: track parent width so the SVG scales 1:1 to its container.
  // Avoids the blurry-at-large-widths problem from a fixed viewBox.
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
  const n = simulated.length;

  // Heavy compute: paths, scales, ticks, event positions. Re-derives only
  // when the underlying data or container width changes. Pointer hover
  // doesn't invalidate any of this.
  const layout = useMemo(() => {
    if (n === 0) return null;

    // Rescale actual curve to the simulation timeline.
    let actualResampled: number[] | null = null;
    if (actual && actual.length > 0) {
      if (actual.length === n) {
        actualResampled = actual;
      } else {
        const out = new Array<number>(n);
        for (let i = 0; i < n; i++) {
          const srcIdx = (i / (n - 1 || 1)) * (actual.length - 1);
          const a = Math.floor(srcIdx);
          const b = Math.min(a + 1, actual.length - 1);
          const t = srcIdx - a;
          out[i] = actual[a]! * (1 - t) + actual[b]! * t;
        }
        actualResampled = out;
      }
    }

    const equityValues = [
      ...simulated,
      ...(actualResampled ?? []),
      startingEquity,
    ];
    const eqMin = Math.min(...equityValues);
    const eqMax = Math.max(...equityValues);
    const eqPad = (eqMax - eqMin) * 0.08 || startingEquity * 0.02;
    const eqLo = eqMin - eqPad;
    const eqHi = eqMax + eqPad;
    const eqRange = eqHi - eqLo || 1;

    const ddMax = Math.max(0.30, ...drawdown);

    const x = (i: number) => PAD.left + (i / (n - 1 || 1)) * innerW;
    const yEq = (v: number) =>
      PAD.top + H_EQUITY - ((v - eqLo) / eqRange) * H_EQUITY;
    const yDd = (v: number) => PAD.top + H_EQUITY + H_GAP + (v / ddMax) * H_DD;

    const xsAll = simulated.map((_, i) => x(i));
    const buildPath = (vals: number[]) => monotonePath(xsAll, vals.map(yEq));

    const simPath = buildPath(simulated);
    const actualPath = actualResampled ? buildPath(actualResampled) : null;
    const ddPath = drawdown
      .map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${yDd(v).toFixed(1)}`)
      .join(' ');

    const tickCount = 4;
    const eqTicks = Array.from({ length: tickCount + 1 }, (_, i) => {
      const v = eqLo + (i / tickCount) * eqRange;
      return { v, y: yEq(v) };
    });
    const baselineY = yEq(startingEquity);

    // Index event markers by their day so the hover layer can find what
    // fired on the hovered day in O(1).
    const visibleEvents = events.filter(
      (e) => VISIBLE_KINDS.has(e.kind) && e.day > 0 && e.day < n,
    );
    const eventsByDay = new Map<number, Event[]>();
    for (const e of visibleEvents) {
      const list = eventsByDay.get(e.day) ?? [];
      list.push(e);
      eventsByDay.set(e.day, list);
    }

    // Precompute x positions for binary search on hover.
    const xs = xsAll;

    return {
      actualResampled,
      simPath,
      actualPath,
      ddPath,
      eqTicks,
      baselineY,
      ddMax,
      x,
      yEq,
      yDd,
      xs,
      visibleEvents,
      eventsByDay,
    };
  }, [actual, drawdown, events, n, simulated, startingEquity, innerW]);

  // Pointer → nearest day-index. Binary search; cheap. rAF-coalesced so a fast
  // mouse does one update per frame, always at the latest position.
  const { schedule: scheduleMove, cancel: cancelMove } = useRafCallback((clientX: number) => {
    if (!containerRef.current || !layout) return;
    const rect = containerRef.current.getBoundingClientRect();
    const userX = ((clientX - rect.left) / rect.width) * W;
    const xs = layout.xs;
    if (xs.length === 0) return;
    let lo = 0;
    let hi = xs.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (xs[mid]! < userX) lo = mid;
      else hi = mid;
    }
    setHoverDay(userX - xs[lo]! < xs[hi]! - userX ? lo : hi);
  });

  // Keyboard control: when the container has focus, arrow keys step through
  // days (Shift = 10-day jumps), Home / End jump to ends, Escape clears the
  // hover state. The same crosshair + tooltip render that mouse hover drives.
  //
  // This is the accessibility path for the chart, a sighted-only mouse
  // interaction would lock keyboard and screen-reader users out of the
  // day-by-day detail the tooltip surfaces.
  //
  // The setHoverDay calls use the functional form so OS-driven arrow-key
  // auto-repeat (~30/sec on most desktops) always reads the latest state
  // instead of a stale closure over hoverDay.
  const onKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (!layout) return;
      const lastIdx = n - 1;
      const step = e.shiftKey ? 10 : 1;
      switch (e.key) {
        case 'ArrowLeft':
          e.preventDefault();
          setHoverDay((prev) => Math.max(0, (prev ?? 0) - step));
          break;
        case 'ArrowRight':
          e.preventDefault();
          setHoverDay((prev) => Math.min(lastIdx, (prev ?? 0) + step));
          break;
        case 'Home':
          e.preventDefault();
          setHoverDay(0);
          break;
        case 'End':
          e.preventDefault();
          setHoverDay(lastIdx);
          break;
        case 'Escape':
          e.preventDefault();
          setHoverDay(null);
          break;
      }
    },
    [layout, n],
  );

  if (n === 0 || !layout) {
    return <p className="text-sm text-ink-muted py-12 text-center">No simulation data.</p>;
  }

  const lastDay = n - 1;
  const hoverActive = hoverDay !== null && hoverDay >= 0 && hoverDay < n;
  const hoverX = hoverActive ? layout.xs[hoverDay!]! : 0;
  const hoverSimY = hoverActive ? layout.yEq(simulated[hoverDay!]!) : 0;
  const hoverActualY =
    hoverActive && layout.actualResampled
      ? layout.yEq(layout.actualResampled[hoverDay!]!)
      : null;
  const hoverDdY = hoverActive ? layout.yDd(drawdown[hoverDay!] ?? 0) : 0;

  // ARIA-live announcement of the hovered day. Screen readers re-announce
  // when the text inside an aria-live region changes; we keep it short so the
  // announcement doesn't drown out the rest of the page.
  const ariaSummary = hoverActive
    ? `Day ${hoverDay}: simulated equity $${Math.round(simulated[hoverDay!]!).toLocaleString()}, drawdown ${(((drawdown[hoverDay!] ?? 0) * 100)).toFixed(1)} percent${
        layout.eventsByDay.get(hoverDay!)?.length
          ? `, events: ${(layout.eventsByDay.get(hoverDay!) ?? [])
              .map(
                (e) =>
                  (EVENT_STYLES[e.kind]?.name ?? e.kind) + ', ' + e.reason,
              )
              .join('; ')}`
          : ''
      }`
    : '';

  return (
    <div
      ref={containerRef}
      className="relative select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-ink/40 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas-card rounded-sm"
      tabIndex={0}
      role="application"
      aria-label="Stress simulation chart. Use arrow keys to step through days, Shift plus arrow for 10-day jumps, Home and End for endpoints, Escape to clear selection."
      onPointerMove={(e) => scheduleMove(e.clientX)}
      onPointerLeave={() => {
        cancelMove();
        setHoverDay(null);
      }}
      onPointerCancel={() => {
        cancelMove();
        setHoverDay(null);
      }}
      onPointerUp={(e) => {
        if (e.pointerType === 'touch') {
          cancelMove();
          setHoverDay(null);
        }
      }}
      onKeyDown={onKeyDown}
    >
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="sr-only"
      >
        {ariaSummary}
      </div>
      <svg
        viewBox={`0 0 ${W} ${H + PAD.top + PAD.bottom}`}
        preserveAspectRatio="none"
        className="w-full h-auto block"
        role="img"
        aria-label="Stress simulation chart with policy equity, drawdown, and event markers."
      >
        {/* Equity panel, grid */}
        {layout.eqTicks.map((t, i) => (
          <g key={`eq-tick-${i}`}>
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
              ${Math.round(t.v / 1000).toLocaleString()}K
            </text>
          </g>
        ))}

        {/* Starting-equity baseline */}
        <line
          x1={PAD.left}
          x2={W - PAD.right}
          y1={layout.baselineY}
          y2={layout.baselineY}
          stroke="currentColor"
          strokeOpacity="0.25"
          strokeDasharray="3 3"
          vectorEffect="non-scaling-stroke"
        />

        {/* Trader's actual equity (overlay, behind simulated) */}
        {layout.actualPath && (
          <path
            d={layout.actualPath}
            fill="none"
            stroke="currentColor"
            strokeOpacity="0.3"
            strokeWidth="1.5"
            strokeDasharray="4 3"
            vectorEffect="non-scaling-stroke"
          />
        )}

        {/* Simulated policy equity */}
        <path
          d={layout.simPath}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinejoin="round"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />

        {/* Event markers, slightly larger + halo when the crosshair lands on
            an event day, so the user sees the marker the tooltip refers to. */}
        {layout.visibleEvents.map((e, i) => {
          const style = EVENT_STYLES[e.kind] ?? { color: 'currentColor', label: '·', name: e.kind };
          const cx = layout.x(e.day);
          const cy = layout.yEq(simulated[e.day] ?? startingEquity);
          const highlighted = hoverActive && e.day === hoverDay;
          return (
            <g key={`evt-${i}`}>
              {highlighted && (
                <circle
                  cx={cx}
                  cy={cy}
                  r={6.5}
                  fill={style.color}
                  opacity="0.18"
                />
              )}
              <circle
                cx={cx}
                cy={cy}
                r={highlighted ? 4 : 3}
                fill={style.color}
              />
            </g>
          );
        })}

        {/* Axis bottom labels for the equity panel */}
        <text
          x={PAD.left}
          y={H_EQUITY + PAD.top + 14}
          fontSize="10"
          className="fill-current"
          opacity="0.45"
          style={{ fontFamily: 'var(--font-mono)' }}
        >
          day 0
        </text>
        <text
          x={W - PAD.right}
          y={H_EQUITY + PAD.top + 14}
          fontSize="10"
          textAnchor="end"
          className="fill-current"
          opacity="0.45"
          style={{ fontFamily: 'var(--font-mono)' }}
        >
          day {lastDay}
        </text>

        {/* Drawdown panel separator */}
        <line
          x1={PAD.left}
          x2={W - PAD.right}
          y1={PAD.top + H_EQUITY + H_GAP / 2}
          y2={PAD.top + H_EQUITY + H_GAP / 2}
          stroke="currentColor"
          strokeOpacity="0.15"
          vectorEffect="non-scaling-stroke"
        />

        {/* Drawdown panel axis */}
        <text
          x={PAD.left - 8}
          y={PAD.top + H_EQUITY + H_GAP + 4}
          textAnchor="end"
          fontSize="9"
          className="fill-current"
          opacity="0.45"
          style={{ fontFamily: 'var(--font-mono)' }}
        >
          0%
        </text>
        <text
          x={PAD.left - 8}
          y={PAD.top + H_EQUITY + H_GAP + H_DD + 4}
          textAnchor="end"
          fontSize="9"
          className="fill-current"
          opacity="0.45"
          style={{ fontFamily: 'var(--font-mono)' }}
        >
          -{Math.round(layout.ddMax * 100)}%
        </text>

        {/* Drawdown fill + line */}
        <path
          d={`${layout.ddPath} L${layout.x(lastDay).toFixed(1)},${PAD.top + H_EQUITY + H_GAP} L${PAD.left},${PAD.top + H_EQUITY + H_GAP} Z`}
          fill="rgb(239 68 68 / 0.18)"
        />
        <path
          d={layout.ddPath}
          fill="none"
          stroke="rgb(239 68 68)"
          strokeOpacity="0.8"
          strokeWidth="1.2"
          vectorEffect="non-scaling-stroke"
        />

        {/* Panel labels */}
        <text
          x={PAD.left}
          y={PAD.top - 2}
          fontSize="10"
          className="fill-current"
          opacity="0.55"
          fontWeight="500"
        >
          EQUITY · simulated policy {layout.actualResampled ? '· vs actual (dashed)' : ''}
        </text>
        <text
          x={PAD.left}
          y={PAD.top + H_EQUITY + H_GAP - 2}
          fontSize="10"
          className="fill-current"
          opacity="0.55"
          fontWeight="500"
        >
          DRAWDOWN
        </text>

        {/* Hover crosshair, spans both panels so the user can read both at once. */}
        {hoverActive && (
          <g>
            <line
              x1={hoverX}
              x2={hoverX}
              y1={PAD.top}
              y2={PAD.top + H_EQUITY + H_GAP + H_DD}
              stroke="currentColor"
              strokeOpacity="0.4"
              strokeDasharray="3 3"
              vectorEffect="non-scaling-stroke"
            />
            {/* Simulated curve dot */}
            <circle
              cx={hoverX}
              cy={hoverSimY}
              r={4}
              fill="currentColor"
              className="stroke-canvas"
              strokeWidth={1.5}
              vectorEffect="non-scaling-stroke"
            />
            {/* Actual curve dot, if present */}
            {hoverActualY !== null && (
              <circle
                cx={hoverX}
                cy={hoverActualY}
                r={3.5}
                fill="currentColor"
                fillOpacity={0.45}
                className="stroke-canvas"
                strokeWidth={1.2}
                vectorEffect="non-scaling-stroke"
              />
            )}
            {/* Drawdown panel dot */}
            <circle
              cx={hoverX}
              cy={hoverDdY}
              r={3.5}
              fill="rgb(239 68 68)"
              className="stroke-canvas"
              strokeWidth={1.2}
              vectorEffect="non-scaling-stroke"
            />
          </g>
        )}
      </svg>

      {/* HTML tooltip layer, positioned in container pixel space so it
          doesn't get squashed by the SVG's preserveAspectRatio="none". */}
      {hoverActive && (
        <StressTooltip
          containerWidth={width || W}
          ratio={hoverX / W}
          day={hoverDay!}
          simEquity={simulated[hoverDay!]!}
          actualEquity={layout.actualResampled ? layout.actualResampled[hoverDay!]! : null}
          startingEquity={startingEquity}
          drawdownPct={drawdown[hoverDay!] ?? 0}
          notional={notional ? notional[hoverDay!] ?? 0 : null}
          events={layout.eventsByDay.get(hoverDay!) ?? []}
        />
      )}
    </div>
  );
}

function StressTooltip({
  containerWidth,
  ratio,
  day,
  simEquity,
  actualEquity,
  startingEquity,
  drawdownPct,
  notional,
  events,
}: {
  containerWidth: number;
  ratio: number;
  day: number;
  simEquity: number;
  actualEquity: number | null;
  startingEquity: number;
  drawdownPct: number;
  notional: number | null;
  events: Event[];
}) {
  const x = ratio * containerWidth;
  const TOOLTIP_W = 220;
  const flip = x > containerWidth - TOOLTIP_W - 16;
  const left = flip
    ? Math.max(8, x - TOOLTIP_W - 12)
    : Math.min(containerWidth - TOOLTIP_W - 8, x + 12);

  const simReturn = (simEquity - startingEquity) / startingEquity;
  const simPositive = simReturn >= 0;

  return (
    <div
      className="pointer-events-none absolute top-3 z-10 rounded-lg border border-line bg-canvas-card/95 backdrop-blur-sm px-3 py-2.5 text-xs shadow-soft"
      style={{ left, width: TOOLTIP_W }}
    >
      <p className="text-ink-subtle text-[10px] uppercase tracking-[0.15em] font-medium">
        Day {day}
      </p>
      <div className="mt-1.5 space-y-1.5">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-ink-subtle text-[11px]">Policy</span>
          <span className="nums font-semibold text-ink text-sm">
            ${Math.round(simEquity).toLocaleString()}
          </span>
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-ink-subtle text-[11px]">vs start</span>
          <span
            className={
              'nums text-[11px] ' +
              (simPositive ? 'text-success' : 'text-danger')
            }
          >
            {simPositive ? '+' : ''}
            {(simReturn * 100).toFixed(2)}%
          </span>
        </div>
        {actualEquity !== null && (
          <div className="flex items-baseline justify-between gap-2 pt-1 border-t border-line">
            <span className="text-ink-subtle text-[11px]">Actual</span>
            <span className="nums text-ink-muted text-[12px]">
              ${Math.round(actualEquity).toLocaleString()}
            </span>
          </div>
        )}
        <div className="flex items-baseline justify-between gap-2 pt-1 border-t border-line">
          <span className="text-ink-subtle text-[11px]">Drawdown</span>
          <span
            className={
              'nums text-[11px] ' +
              (drawdownPct > 0.001 ? 'text-danger' : 'text-ink-muted')
            }
          >
            {drawdownPct > 0.001 ? '-' : ''}
            {(drawdownPct * 100).toFixed(2)}%
          </span>
        </div>
        {notional !== null && notional > 0 && (
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-ink-subtle text-[11px]">Open notional</span>
            <span className="nums text-ink-muted text-[11px]">
              ${Math.round(notional).toLocaleString()}
            </span>
          </div>
        )}
      </div>
      {events.length > 0 && (
        <div className="mt-2 pt-2 border-t border-line space-y-1.5">
          {events.map((e, i) => {
            const style = EVENT_STYLES[e.kind] ?? {
              color: 'currentColor',
              label: '·',
              name: e.kind,
            };
            return (
              <div key={i} className="flex items-start gap-1.5">
                <span
                  aria-hidden
                  className="inline-block w-1.5 h-1.5 rounded-full mt-1 shrink-0"
                  style={{ background: style.color }}
                />
                <div className="min-w-0">
                  <p className="text-[10px] uppercase tracking-wider text-ink-subtle font-medium">
                    {style.name}
                  </p>
                  <p className="text-[11px] text-ink-muted leading-snug mt-0.5">
                    {e.reason}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
