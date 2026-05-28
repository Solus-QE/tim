/**
 * Single-path stress chart. Two stacked panels:
 *   - Equity panel: simulated policy curve + trader's actual recorded curve
 *     overlaid on the same time axis. Event markers pinned at notable days.
 *   - Drawdown panel: simulated policy's drawdown from peak, in red below zero.
 *
 * Server-rendered SVG. No client JS. The hover affordance is browser-native
 * via <title> elements on event markers — we don't ship a tooltip framework
 * for what's essentially a static financial chart.
 *
 * This replaces the v1 fan chart. The pitch is no longer "here's a
 * distribution of outcomes," it's "here's exactly what would have happened
 * day-by-day, and here's what actually happened next to it."
 */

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
  /** Notional exposure each day (USD). Reserved for a future exposure ribbon. */
  notional?: number[];
  events: Event[];
  startingEquity: number;
  /** Whether the path is a tagged historical event. Reserved for future flavor-keyed styling. */
  flavor?: 'historical-calibrated' | 'synthetic' | 'shock' | string;
};

const W = 760;
const H_EQUITY = 240;
const H_DD = 80;
const H_GAP = 12;
const H = H_EQUITY + H_GAP + H_DD;
const PAD = { top: 14, right: 16, bottom: 26, left: 60 };

// Which event kinds we render visually. The rest are recorded but not shown
// as markers (would clutter; the narrative still references them).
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

const EVENT_STYLES: Record<string, { color: string; label: string }> = {
  entry: { color: 'rgb(34 197 94 / 0.7)', label: '↑' },
  exit: { color: 'rgb(100 116 139 / 0.7)', label: '·' },
  stop_loss_hit: { color: 'rgb(239 68 68 / 0.85)', label: '×' },
  sit_out_start: { color: 'rgb(249 115 22 / 0.7)', label: '○' },
  sit_out_end: { color: 'rgb(34 197 94 / 0.5)', label: '○' },
  vol_regime_change: { color: 'rgb(168 85 247 / 0.6)', label: '~' },
  annotation: { color: 'rgb(59 130 246 / 0.85)', label: '◆' },
  peak_equity: { color: 'rgb(34 197 94 / 0.9)', label: '▲' },
  trough_equity: { color: 'rgb(239 68 68 / 0.9)', label: '▼' },
};

export function StressChart({
  simulated,
  actual,
  drawdown,
  notional: _notional,
  events,
  startingEquity,
  flavor: _flavor,
}: Props) {
  if (simulated.length === 0) {
    return <p className="text-sm text-ink-muted py-12 text-center">No simulation data.</p>;
  }
  const n = simulated.length;
  const innerW = W - PAD.left - PAD.right;

  // Rescale actual curve to the simulation timeline. If actual has more
  // points than simulated, we downsample linearly; if fewer, we stretch.
  const actualResampled: number[] | null = (() => {
    if (!actual || actual.length === 0) return null;
    if (actual.length === n) return actual;
    const out = new Array(n);
    for (let i = 0; i < n; i++) {
      const srcIdx = (i / (n - 1 || 1)) * (actual.length - 1);
      const a = Math.floor(srcIdx);
      const b = Math.min(a + 1, actual.length - 1);
      const t = srcIdx - a;
      out[i] = actual[a]! * (1 - t) + actual[b]! * t;
    }
    return out;
  })();

  // Equity panel domain — include the trader's actual curve so both are visible.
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

  // Drawdown panel domain — fixed [0, max(0.30, observed max)] for legibility.
  const ddMax = Math.max(0.30, ...drawdown);

  const x = (i: number) => PAD.left + (i / (n - 1 || 1)) * innerW;
  const yEq = (v: number) =>
    PAD.top + H_EQUITY - ((v - eqLo) / eqRange) * H_EQUITY;
  const yDd = (v: number) =>
    PAD.top + H_EQUITY + H_GAP + (v / ddMax) * H_DD;

  const path = (vals: number[]) =>
    vals
      .map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${yEq(v).toFixed(1)}`)
      .join(' ');

  const ddPath = drawdown
    .map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${yDd(v).toFixed(1)}`)
    .join(' ');

  // Equity panel ticks: 5 evenly-spaced labels.
  const tickCount = 4;
  const eqTicks = Array.from({ length: tickCount + 1 }, (_, i) => {
    const v = eqLo + (i / tickCount) * eqRange;
    return { v, y: yEq(v) };
  });
  const baselineY = yEq(startingEquity);

  const visibleEvents = events.filter((e) => VISIBLE_KINDS.has(e.kind) && e.day > 0 && e.day < n);

  return (
    <svg
      viewBox={`0 0 ${W} ${H + PAD.top + PAD.bottom}`}
      className="w-full h-auto block"
      role="img"
      aria-label="Stress simulation chart with policy equity, drawdown, and event markers."
    >
      {/* Equity panel — grid */}
      {eqTicks.map((t, i) => (
        <g key={`eq-tick-${i}`}>
          <line
            x1={PAD.left}
            x2={W - PAD.right}
            y1={t.y}
            y2={t.y}
            stroke="currentColor"
            strokeOpacity="0.08"
          />
          <text
            x={PAD.left - 8}
            y={t.y + 4}
            textAnchor="end"
            fontSize="10"
            className="fill-current"
            opacity="0.45"
          >
            ${Math.round(t.v / 1000).toLocaleString()}K
          </text>
        </g>
      ))}

      {/* Starting-equity baseline */}
      <line
        x1={PAD.left}
        x2={W - PAD.right}
        y1={baselineY}
        y2={baselineY}
        stroke="currentColor"
        strokeOpacity="0.25"
        strokeDasharray="3 3"
      />

      {/* Trader's actual equity (overlay, behind simulated) */}
      {actualResampled && (
        <>
          <path
            d={path(actualResampled)}
            fill="none"
            stroke="currentColor"
            strokeOpacity="0.3"
            strokeWidth="1.5"
            strokeDasharray="4 3"
          />
          <title>Actual recorded performance (resampled to scenario window)</title>
        </>
      )}

      {/* Simulated policy equity */}
      <path
        d={path(simulated)}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
        strokeLinecap="round"
      />

      {/* Event markers on the simulated line */}
      {visibleEvents.map((e, i) => {
        const style = EVENT_STYLES[e.kind] ?? { color: 'currentColor', label: '·' };
        const cx = x(e.day);
        const cy = yEq(simulated[e.day] ?? startingEquity);
        return (
          <g key={`evt-${i}`}>
            <circle cx={cx} cy={cy} r="3" fill={style.color}>
              <title>{`Day ${e.day} · ${e.kind}\n${e.reason}`}</title>
            </circle>
          </g>
        );
      })}

      {/* Equity panel axis labels */}
      <text x={PAD.left} y={H_EQUITY + PAD.top + 14} fontSize="10" className="fill-current" opacity="0.45">
        day 0
      </text>
      <text
        x={W - PAD.right}
        y={H_EQUITY + PAD.top + 14}
        fontSize="10"
        textAnchor="end"
        className="fill-current"
        opacity="0.45"
      >
        day {n - 1}
      </text>

      {/* Drawdown panel separator */}
      <line
        x1={PAD.left}
        x2={W - PAD.right}
        y1={PAD.top + H_EQUITY + H_GAP / 2}
        y2={PAD.top + H_EQUITY + H_GAP / 2}
        stroke="currentColor"
        strokeOpacity="0.15"
      />

      {/* Drawdown panel — axis */}
      <text
        x={PAD.left - 8}
        y={PAD.top + H_EQUITY + H_GAP + 4}
        textAnchor="end"
        fontSize="9"
        className="fill-current"
        opacity="0.45"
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
      >
        -{Math.round(ddMax * 100)}%
      </text>

      {/* Drawdown fill */}
      <path
        d={`${ddPath} L${x(n - 1).toFixed(1)},${PAD.top + H_EQUITY + H_GAP} L${PAD.left},${PAD.top + H_EQUITY + H_GAP} Z`}
        fill="rgb(239 68 68 / 0.18)"
      />
      <path d={ddPath} fill="none" stroke="rgb(239 68 68)" strokeOpacity="0.8" strokeWidth="1.2" />

      {/* Panel labels */}
      <text x={PAD.left} y={PAD.top - 2} fontSize="10" className="fill-current" opacity="0.55" fontWeight="500">
        EQUITY · simulated policy {actualResampled ? '· vs actual (dashed)' : ''}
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
    </svg>
  );
}
