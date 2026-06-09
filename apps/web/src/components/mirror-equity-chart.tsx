'use client';

import { useMemo, useRef, useState, useEffect } from 'react';

import { monotonePath } from '@/lib/chart-path';
import { useRafCallback } from '@/lib/use-raf-callback';

export type MirrorEquityPoint = {
  at: string;
  trader_equity: number;
  investor_equity: number;
  /** Investor equity after the high-watermark performance fee. Optional so
   *  callers that don't compute fees can omit it (the line is hidden). */
  investor_equity_net?: number;
};

type Props = {
  points: MirrorEquityPoint[];
  traderStartingEquity: number;
  investorAllocation: number;
  height?: number;
};

const PAD = { top: 16, right: 16, bottom: 32, left: 56 };

/**
 * Side-by-side equity overlay (trader vs investor mirror, gross and net-of-fee).
 *
 * All series plot in return % so a $50K investor account and a $100K trader
 * account overlay perfectly. When the points carry `investor_equity_net`, a
 * third dimmed/dotted line shows the investor return after the high-watermark
 * performance fee. Crosshair shows each series' value at the hovered date.
 */
export function MirrorEquityChart({
  points,
  traderStartingEquity,
  investorAllocation,
  height = 360,
}: Props) {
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

  const {
    traderPath,
    investorPath,
    netPath,
    hasNet,
    xs,
    traderYs,
    investorYs,
    netYs,
    ticks,
    dateTicks,
    zeroY,
    traderReturns,
    investorReturns,
    netReturns,
  } = useMemo(() => {
    if (points.length === 0) {
      return {
        traderPath: '',
        investorPath: '',
        netPath: '',
        hasNet: false,
        xs: [],
        traderYs: [],
        investorYs: [],
        netYs: [],
        ticks: [],
        dateTicks: [],
        zeroY: PAD.top + innerH / 2,
        traderReturns: [],
        investorReturns: [],
        netReturns: [],
      };
    }

    const traderReturns = points.map(
      (p) => (p.trader_equity - traderStartingEquity) / traderStartingEquity,
    );
    const investorReturns = points.map(
      (p) => (p.investor_equity - investorAllocation) / investorAllocation,
    );
    const hasNet = points.every((p) => typeof p.investor_equity_net === 'number');
    const netReturns = hasNet
      ? points.map((p) => (p.investor_equity_net! - investorAllocation) / investorAllocation)
      : [];

    const all = [0, ...traderReturns, ...investorReturns, ...netReturns];
    const lo = Math.min(...all);
    const hi = Math.max(...all);
    const pad = Math.max((hi - lo) * 0.08, 0.001);
    const yLo = lo - pad;
    const yHi = hi + pad;
    const range = yHi - yLo || 1;

    const xs = points.map((_, i) => PAD.left + (i / Math.max(points.length - 1, 1)) * innerW);
    const y = (v: number) => PAD.top + innerH - ((v - yLo) / range) * innerH;
    const traderYs = traderReturns.map(y);
    const investorYs = investorReturns.map(y);
    const netYs = netReturns.map(y);

    const toPath = (yy: number[]) => monotonePath(xs, yy);

    const tickCount = 4;
    const ticks = Array.from({ length: tickCount + 1 }, (_, i) => {
      const v = yLo + (i / tickCount) * range;
      return { value: v, y: y(v) };
    });

    const dateIdxs = [0, Math.floor((points.length - 1) / 2), points.length - 1].filter(
      (v, i, a) => a.indexOf(v) === i,
    );
    const dateTicks = dateIdxs.map((i) => ({
      label: formatDateShort(points[i]!.at),
      x: xs[i]!,
    }));

    return {
      traderPath: toPath(traderYs),
      investorPath: toPath(investorYs),
      netPath: hasNet ? toPath(netYs) : '',
      hasNet,
      xs,
      traderYs,
      investorYs,
      netYs,
      ticks,
      dateTicks,
      zeroY: y(0),
      traderReturns,
      investorReturns,
      netReturns,
    };
  }, [points, traderStartingEquity, investorAllocation, innerW, innerH]);

  // rAF-coalesced pointer tracking: one state update per frame at the latest
  // position, so the crosshair tracks the cursor without trailing it.
  const { schedule: scheduleMove, cancel: cancelMove } = useRafCallback((clientX: number) => {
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
  });

  const tooltip =
    hoverIdx !== null
      ? {
          date: formatDateLong(points[hoverIdx]!.at),
          trader: traderReturns[hoverIdx]!,
          investor: investorReturns[hoverIdx]!,
          net: hasNet ? netReturns[hoverIdx]! : null,
        }
      : null;

  return (
    <div
      ref={containerRef}
      className="relative select-none"
      style={{ height, touchAction: 'none' }}
      onPointerMove={(e) => scheduleMove(e.clientX)}
      onPointerLeave={() => {
        cancelMove();
        setHoverIdx(null);
      }}
      onPointerCancel={() => {
        cancelMove();
        setHoverIdx(null);
      }}
      onPointerUp={(e) => {
        if (e.pointerType === 'touch') {
          cancelMove();
          setHoverIdx(null);
        }
      }}
    >
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        className="w-full h-full block"
        role="img"
        aria-label="Trader vs investor equity, gross and net of performance fee"
      >
        {/* Gridlines + y-axis labels (return %) */}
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
              {`${(t.value * 100).toFixed(t.value === 0 ? 1 : 1)}%`}
            </text>
          </g>
        ))}

        {/* Zero baseline */}
        <line
          x1={PAD.left}
          x2={W - PAD.right}
          y1={zeroY}
          y2={zeroY}
          className="stroke-ink/25"
          strokeDasharray="4 4"
          vectorEffect="non-scaling-stroke"
        />

        {/* Trader (brand indigo) */}
        <path
          d={traderPath}
          fill="none"
          style={{ stroke: 'rgb(var(--brand))' }}
          strokeWidth={2}
          strokeOpacity={0.9}
          strokeLinejoin="round"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
        {/* Investor gross (green, dashed) */}
        <path
          d={investorPath}
          fill="none"
          style={{ stroke: 'rgb(var(--success))' }}
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
          strokeDasharray="3 3"
          vectorEffect="non-scaling-stroke"
        />
        {/* Investor net of performance fee (green, dimmed + finely dotted) */}
        {hasNet && (
          <path
            d={netPath}
            fill="none"
            style={{ stroke: 'rgb(var(--success))' }}
            strokeWidth={2}
            strokeOpacity={0.5}
            strokeLinejoin="round"
            strokeLinecap="round"
            strokeDasharray="1 4"
            vectorEffect="non-scaling-stroke"
          />
        )}

        {/* X-axis date labels */}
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

        {/* Hover overlay, crosshair + markers glide between snaps */}
        {hoverIdx !== null && xs[hoverIdx] !== undefined && (
          <>
            <g style={{ transform: `translateX(${xs[hoverIdx]!}px)` }}>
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
                  {formatDateShort(points[hoverIdx]!.at)}
                </text>
              </g>
            </g>
            <g style={{ transform: `translate(${xs[hoverIdx]!}px, ${traderYs[hoverIdx]!}px)` }}>
              <circle r={4} style={{ fill: 'rgb(var(--brand))' }} className="stroke-canvas" strokeWidth={2} vectorEffect="non-scaling-stroke" />
            </g>
            <g style={{ transform: `translate(${xs[hoverIdx]!}px, ${investorYs[hoverIdx]!}px)` }}>
              <circle r={4} style={{ fill: 'rgb(var(--success))' }} className="stroke-canvas" strokeWidth={2} vectorEffect="non-scaling-stroke" />
            </g>
            {hasNet && netYs[hoverIdx] !== undefined && (
              <g style={{ transform: `translate(${xs[hoverIdx]!}px, ${netYs[hoverIdx]!}px)` }}>
                <circle r={3} style={{ fill: 'rgb(var(--success))' }} fillOpacity={0.5} className="stroke-canvas" strokeWidth={2} vectorEffect="non-scaling-stroke" />
              </g>
            )}
          </>
        )}
      </svg>

      {/* Legend */}
      <div className="absolute bottom-0 left-14 flex items-center gap-5 text-xs text-ink-muted">
        <span className="inline-flex items-center gap-2">
          <span className="inline-block h-[2px] w-5 bg-accent/85" />
          Trader
        </span>
        <span className="inline-flex items-center gap-2">
          <span
            className="inline-block h-[2px] w-5"
            style={{
              background:
                'repeating-linear-gradient(90deg, rgb(var(--success)) 0 3px, transparent 3px 6px)',
            }}
          />
          Your mirror
        </span>
        {hasNet && (
          <span className="inline-flex items-center gap-2">
            <span
              className="inline-block h-[2px] w-5 opacity-50"
              style={{
                background:
                  'repeating-linear-gradient(90deg, rgb(var(--success)) 0 1px, transparent 1px 5px)',
              }}
            />
            After fee
          </span>
        )}
      </div>

      {/* Tooltip */}
      {tooltip && hoverIdx !== null && (
        <MirrorTooltip
          containerWidth={width || W}
          ratio={xs[hoverIdx]! / W}
          date={tooltip.date}
          trader={tooltip.trader}
          investor={tooltip.investor}
          net={tooltip.net}
        />
      )}
    </div>
  );
}

function MirrorTooltip({
  containerWidth,
  ratio,
  date,
  trader,
  investor,
  net,
}: {
  containerWidth: number;
  ratio: number;
  date: string;
  trader: number;
  investor: number;
  net: number | null;
}) {
  const x = ratio * containerWidth;
  const W = 180;
  const flip = x > containerWidth - W - 16;
  const left = flip ? Math.max(8, x - W - 12) : Math.min(containerWidth - W - 8, x + 12);
  return (
    <div
      className="pointer-events-none absolute top-3 z-10 rounded-lg border border-line bg-canvas-card/95 shadow-soft backdrop-blur-sm px-3 py-2 text-xs"
      style={{ left, width: W }}
    >
      <p className="text-ink-subtle text-[10px] uppercase tracking-[0.15em] font-medium">{date}</p>
      <div className="mt-1.5 grid grid-cols-2 gap-x-2 gap-y-0.5">
        <span className="text-ink-subtle text-[11px]">Trader</span>
        <span
          className={
            'nums text-right text-[12px] font-medium ' +
            (trader >= 0 ? 'text-success' : 'text-danger')
          }
        >
          {trader >= 0 ? '+' : ''}
          {(trader * 100).toFixed(2)}%
        </span>
        <span className="text-ink-subtle text-[11px]">Your mirror</span>
        <span
          className={
            'nums text-right text-[12px] font-medium ' +
            (investor >= 0 ? 'text-success' : 'text-danger')
          }
        >
          {investor >= 0 ? '+' : ''}
          {(investor * 100).toFixed(2)}%
        </span>
        {net !== null && (
          <>
            <span className="text-ink-subtle text-[11px]">After fee</span>
            <span
              className={
                'nums text-right text-[12px] font-medium ' +
                (net >= 0 ? 'text-success/80' : 'text-danger/80')
              }
            >
              {net >= 0 ? '+' : ''}
              {(net * 100).toFixed(2)}%
            </span>
          </>
        )}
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
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}
