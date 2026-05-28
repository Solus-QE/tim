/**
 * Fan chart for stress-simulation output.
 *
 * Shows the P10-P90 band as a filled area, the median as a solid line,
 * and a faint sample of individual paths underneath. SVG, server-rendered,
 * no client JS — same approach as the equity-curve chart on profiles.
 */

type Props = {
  median: number[];
  p10: number[];
  p90: number[];
  samples: number[][];
  startingEquity: number;
};

const W = 720;
const H = 280;
const PAD = { top: 12, right: 18, bottom: 28, left: 56 };

export function StressFanChart({ median, p10, p90, samples, startingEquity }: Props) {
  if (median.length === 0) {
    return (
      <p className="text-sm text-ink-muted py-12 text-center">No simulation data.</p>
    );
  }
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const n = median.length;

  // Domain: include the full sample range plus starting equity.
  const allValues = [
    ...median,
    ...p10,
    ...p90,
    ...samples.flat(),
    startingEquity,
  ];
  const min = Math.min(...allValues);
  const max = Math.max(...allValues);
  const range = max - min || 1;

  const x = (i: number) => PAD.left + (i / Math.max(n - 1, 1)) * innerW;
  const y = (v: number) => PAD.top + innerH - ((v - min) / range) * innerH;

  // Build the area path: top edge p90 left-to-right, bottom edge p10 right-to-left.
  const upper = p90.map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const lower = p10
    .slice()
    .reverse()
    .map((v, idx) => {
      const realIdx = p10.length - 1 - idx;
      return `L${x(realIdx).toFixed(1)},${y(v).toFixed(1)}`;
    })
    .join(' ');
  const areaPath = `${upper} ${lower} Z`;

  const medianPath = median
    .map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(v).toFixed(1)}`)
    .join(' ');

  // Sample paths thinned to avoid SVG bloat.
  const sampleStep = Math.max(1, Math.ceil(samples.length / 20));
  const renderedSamples = samples
    .filter((_, i) => i % sampleStep === 0)
    .slice(0, 20);

  const baselineY = y(startingEquity);

  // y-axis ticks at 5 levels.
  const tickCount = 4;
  const ticks = Array.from({ length: tickCount + 1 }, (_, i) => {
    const v = min + (i / tickCount) * range;
    return { v, y: y(v) };
  });

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block" role="img" aria-label="Stress simulation fan chart">
      <defs>
        <linearGradient id="band-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="currentColor" stopOpacity="0.18" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0.04" />
        </linearGradient>
      </defs>

      {/* Y-axis grid + labels */}
      {ticks.map((t, i) => (
        <g key={i}>
          <line
            x1={PAD.left}
            x2={W - PAD.right}
            y1={t.y}
            y2={t.y}
            stroke="currentColor"
            strokeOpacity="0.08"
            strokeWidth="1"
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
        strokeWidth="1"
      />

      {/* Sample paths (faint) */}
      {renderedSamples.map((path, i) => {
        const d = path
          .map((v, idx) => `${idx === 0 ? 'M' : 'L'}${x(idx).toFixed(1)},${y(v).toFixed(1)}`)
          .join(' ');
        return (
          <path
            key={i}
            d={d}
            fill="none"
            stroke="currentColor"
            strokeOpacity="0.06"
            strokeWidth="1"
          />
        );
      })}

      {/* P10-P90 band */}
      <path d={areaPath} fill="url(#band-fill)" />

      {/* Median line */}
      <path
        d={medianPath}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
        strokeLinecap="round"
      />

      {/* X-axis day labels */}
      <text
        x={PAD.left}
        y={H - 6}
        fontSize="10"
        className="fill-current"
        opacity="0.45"
      >
        day 0
      </text>
      <text
        x={W - PAD.right}
        y={H - 6}
        fontSize="10"
        textAnchor="end"
        className="fill-current"
        opacity="0.45"
      >
        day {n - 1}
      </text>
    </svg>
  );
}
