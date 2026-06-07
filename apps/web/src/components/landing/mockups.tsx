import { type TraderCardData } from '@/components/trader-card';
import { fmtPct } from '@/lib/utils';

/*
 * Small product mockups for the landing cards. Pure, static, server-rendered
 * SVG/markup. Mostly monochrome (ink on the card surface), so they read like
 * real product UI rather than colourful stock illustrations; P&L keeps its
 * semantic colour where it carries meaning. Illustrative UI, not seeded
 * performance, so no DEMO banner needed.
 */

const CW = 100;
const CH = 40;

function toPath(series: number[], close = false): string {
  const n = series.length;
  const pts: Array<[number, number]> = series.map((v, i) => [
    (i / (n - 1)) * CW,
    CH - v * (CH - 4) - 2,
  ]);
  const line = pts
    .map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`)
    .join(' ');
  return close ? `${line} L${CW} ${CH} L0 ${CH} Z` : line;
}

const SERIES = {
  up: [0.12, 0.2, 0.16, 0.28, 0.26, 0.4, 0.48, 0.44, 0.6, 0.68, 0.64, 0.82, 0.92],
  shock: [0.74, 0.8, 0.84, 0.78, 0.86, 0.5, 0.32, 0.4, 0.52, 0.62, 0.68, 0.8, 0.88],
};

/** Framed app panel the mockups sit inside. */
export function ProductWindow({
  label,
  children,
  className = '',
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`overflow-hidden rounded-lg border border-line bg-canvas ${className}`}>
      <div className="flex items-center gap-2 border-b border-line px-3 py-2">
        <span className="flex gap-1" aria-hidden>
          <span className="h-1.5 w-1.5 rounded-full bg-ink/20" />
          <span className="h-1.5 w-1.5 rounded-full bg-ink/20" />
          <span className="h-1.5 w-1.5 rounded-full bg-ink/20" />
        </span>
        <span className="ml-1 font-mono text-[10px] tracking-tight text-ink-subtle">{label}</span>
      </div>
      <div className="p-3.5">{children}</div>
    </div>
  );
}

/** Monochrome area + line chart with a faint baseline. */
export function MiniEquityChart({ variant = 'up' }: { variant?: keyof typeof SERIES }) {
  const series = SERIES[variant];
  return (
    <svg viewBox={`0 0 ${CW} ${CH}`} preserveAspectRatio="none" className="h-16 w-full text-ink" aria-hidden>
      <line x1="0" y1={CH - 2} x2={CW} y2={CH - 2} stroke="currentColor" strokeWidth={0.5} opacity={0.15} vectorEffect="non-scaling-stroke" />
      <path d={toPath(series, true)} fill="currentColor" opacity={0.06} />
      <path
        d={toPath(series)}
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        strokeLinejoin="round"
        strokeLinecap="round"
        opacity={0.85}
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

/** Two overlaid curves — the trader and a scaled mirror following it. */
export function MiniMirror() {
  const trader = SERIES.up;
  const investor = trader.map((v) => v * 0.82 + 0.03);
  return (
    <div className="text-ink">
      <svg viewBox={`0 0 ${CW} ${CH}`} preserveAspectRatio="none" className="h-14 w-full" aria-hidden>
        <path d={toPath(trader)} fill="none" stroke="currentColor" strokeWidth={1.5} opacity={0.9} vectorEffect="non-scaling-stroke" />
        <path d={toPath(investor)} fill="none" stroke="currentColor" strokeWidth={1.25} strokeDasharray="3 2" opacity={0.45} vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="mt-2.5 flex items-center gap-4 text-[10px] text-ink-subtle">
        <span className="flex items-center gap-1.5"><span className="h-px w-3 bg-ink" /> Trader</span>
        <span className="flex items-center gap-1.5"><span className="h-px w-3 bg-ink/40" /> Your account</span>
      </div>
    </div>
  );
}

/** Three hash-linked blocks. */
export function MiniChain() {
  const blocks = ['a1f3…9c2', '7b0e…4d1', 'e92c…0af'];
  return (
    <div className="flex items-center gap-1">
      {blocks.map((h, i) => (
        <div key={h} className="flex items-center gap-1">
          {i > 0 && <span aria-hidden className="text-ink-subtle">·</span>}
          <div className="rounded border border-line px-1.5 py-1.5 text-center">
            <span className="block h-1 w-1 rounded-full bg-ink/40" aria-hidden />
            <span className="mt-1 block font-mono text-[9px] text-ink-muted">{h}</span>
          </div>
        </div>
      ))}
      <span className="ml-1.5 font-mono text-[10px] text-ink-muted">valid</span>
    </div>
  );
}

/** A "fee on profit" split bar. */
export function MiniFeeBar() {
  return (
    <div className="text-ink">
      <div className="flex h-6 w-full overflow-hidden rounded border border-line text-[9px] font-semibold">
        <div className="flex items-center justify-center text-ink-muted" style={{ width: '80%', background: 'rgb(var(--ink) / 0.05)' }}>
          You keep 80%
        </div>
        <div className="flex items-center justify-center bg-ink/[0.12] text-ink-muted" style={{ width: '20%' }}>
          Fee
        </div>
      </div>
      <p className="mt-2.5 text-[10px] text-ink-subtle">High-watermark, charged on profit only</p>
    </div>
  );
}

/** A compact "chain valid" verification panel. */
export function MiniVerify() {
  return (
    <div className="text-ink">
      <div className="flex items-center gap-2">
        <span className="flex h-4 w-4 items-center justify-center rounded-full border border-ink/30" aria-hidden>
          <svg viewBox="0 0 24 24" className="h-2.5 w-2.5" fill="none" stroke="currentColor" strokeWidth={3}>
            <path d="M20 6 9 17l-5-5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
        <span className="text-[13px] font-semibold">Chain valid</span>
      </div>
      <dl className="mt-2.5 space-y-1 font-mono text-[10px]">
        <Row label="root" value="3f9a…e71" />
        <Row label="length" value="1,284" />
        <Row label="btc anchor" value="confirmed" />
      </dl>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-ink-subtle">{label}</dt>
      <dd className="text-ink-muted">{value}</dd>
    </div>
  );
}

/** Compact tear-sheet of the featured trader (a small ledger-style fact box). */
export function MiniTearSheet({ trader }: { trader: TraderCardData | null }) {
  if (!trader) {
    return <p className="text-[13px] text-ink-muted">Verified profiles load here as traders onboard.</p>;
  }
  const ret = trader.metrics.totalReturn ?? 0;
  return (
    <div className="text-ink">
      <div className="flex items-center justify-between gap-3 border-b border-line pb-2.5">
        <span className="text-[13px] font-semibold">{trader.displayName}</span>
        <span className="flex items-center gap-1.5 font-mono text-[10px] text-ink-muted">
          <span className="h-1.5 w-1.5 rounded-full bg-ink/40" /> verified
        </span>
      </div>
      <div className="flex items-end justify-between gap-3 pt-2.5">
        <span className="font-mono text-[10px] uppercase tracking-wide text-ink-subtle">12-mo return</span>
        <span className={'nums text-xl font-semibold leading-none ' + (ret >= 0 ? 'text-success' : 'text-danger')}>
          {fmtPct(trader.metrics.totalReturn)}
        </span>
      </div>
    </div>
  );
}

/** Faint constellation graphic for the hero card. */
export function MiniStarfield() {
  const stars: Array<[number, number, number]> = [
    [12, 14, 1], [28, 30, 1.4], [44, 10, 1], [60, 26, 1.8], [76, 16, 1],
    [88, 34, 1.3], [20, 46, 1], [52, 48, 1], [70, 44, 1.3], [36, 22, 1], [84, 50, 1], [16, 30, 1.3],
  ];
  return (
    <svg viewBox="0 0 100 60" className="h-full w-full text-ink" aria-hidden>
      {stars.map(([x, y, r], i) => (
        <circle key={i} cx={x} cy={y} r={r} fill="currentColor" opacity={0.18 + (i % 4) * 0.12} />
      ))}
      <circle cx={60} cy={26} r={2.4} fill="currentColor" opacity={0.8} />
      <line x1={60} y1={26} x2={44} y2={10} stroke="currentColor" strokeWidth={0.4} opacity={0.2} />
      <line x1={60} y1={26} x2={76} y2={16} stroke="currentColor" strokeWidth={0.4} opacity={0.2} />
      <line x1={60} y1={26} x2={70} y2={44} stroke="currentColor" strokeWidth={0.4} opacity={0.2} />
    </svg>
  );
}
