import Link from 'next/link';
import { fmtPct, fmtPctUnsigned, fmtRatio } from '@/lib/utils';

export type TraderCardData = {
  publicSlug: string;
  displayName: string;
  bio: string;
  isDemoSeed: boolean;
  performanceFeeShare: number;
  metrics: {
    totalReturn: number | null;
    sharpe: number | null;
    maxDrawdown: number | null;
    tradeCount: number;
    monthlyReturn: number | null;
  };
};

export function TraderCard({ trader }: { trader: TraderCardData }) {
  const ret = trader.metrics.totalReturn ?? 0;
  return (
    <Link href={`/t/${trader.publicSlug}`} className="group block">
      <div className="h-full rounded-xl border border-line bg-canvas-card p-6 shadow-soft transition-colors hover:border-ink/30">
        <div className="mb-4 flex items-baseline justify-between gap-3">
          <div className="min-w-0">
            <h3 className="display truncate text-lg leading-tight text-ink underline-offset-4 group-hover:underline">
              {trader.displayName}
              {trader.isDemoSeed && (
                <span className="label ml-2 align-middle text-warn">Demo</span>
              )}
            </h3>
            <p className="mt-1.5 flex items-center gap-1.5 text-xs text-ink-subtle">
              <span className="dot bg-term-green" />
              Verified · {trader.metrics.tradeCount.toLocaleString()} trades
            </p>
          </div>
          <div className="shrink-0 text-right">
            <p
              className={
                'nums text-lg font-semibold leading-none ' +
                (ret >= 0 ? 'text-success' : 'text-danger')
              }
            >
              {fmtPct(trader.metrics.totalReturn)}
            </p>
            <p className="mt-1 text-[10px] uppercase tracking-wider text-ink-subtle">12-mo</p>
          </div>
        </div>
        <p className="line-clamp-2 min-h-[2.5rem] text-sm leading-relaxed text-ink-muted">
          {trader.bio}
        </p>
        <dl className="mt-5 grid grid-cols-3 gap-x-4 border-t border-line pt-5 text-xs">
          <Metric label="Sharpe" value={fmtRatio(trader.metrics.sharpe)} />
          <Metric
            label="Max DD"
            value={fmtPctUnsigned(trader.metrics.maxDrawdown, 1)}
            tone="negative"
          />
          <Metric label="Fee" value={`${(trader.performanceFeeShare * 100).toFixed(0)}%`} />
        </dl>
      </div>
    </Link>
  );
}

function Metric({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: 'positive' | 'negative';
}) {
  const cls =
    tone === 'negative' ? 'text-danger/90' : tone === 'positive' ? 'text-success/90' : 'text-ink';
  return (
    <div>
      <dt className="text-[10px] uppercase tracking-[0.12em] text-ink-subtle">{label}</dt>
      <dd className={`nums mt-1 text-sm font-semibold ${cls}`}>{value}</dd>
    </div>
  );
}
