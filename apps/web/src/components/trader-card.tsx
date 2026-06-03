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
    <Link href={`/t/${trader.publicSlug}`} className="block group">
      <div className="h-full border border-line p-6 transition-colors hover:border-line-strong hover:bg-ink/[0.02]">
        <div className="flex items-baseline justify-between gap-3 mb-4">
          <div className="min-w-0">
            <h3 className="font-mono font-medium tracking-tight text-base leading-tight text-ink truncate">
              {trader.displayName}
              {trader.isDemoSeed && (
                <span className="ml-2 text-xs italic text-ink-subtle font-normal">
                  demo
                </span>
              )}
            </h3>
            <p className="mt-1.5 flex items-center gap-1.5 font-mono text-xs text-ink-subtle">
              <span className="dot bg-term-green" />
              verified · {trader.metrics.tradeCount.toLocaleString()} trades
            </p>
          </div>
          <div className="text-right shrink-0">
            <p
              className={
                'nums text-lg font-medium leading-none ' +
                (ret >= 0 ? 'text-success' : 'text-danger')
              }
            >
              {fmtPct(trader.metrics.totalReturn)}
            </p>
            <p className="text-[10px] text-ink-subtle mt-1 font-mono tracking-wider">12-mo</p>
          </div>
        </div>
        <p className="text-sm text-ink-muted leading-relaxed line-clamp-2 min-h-[2.5rem]">
          {trader.bio}
        </p>
        <dl className="grid grid-cols-3 gap-x-4 gap-y-1 mt-5 pt-5 border-t border-line text-xs">
          <Metric label="Sharpe" value={fmtRatio(trader.metrics.sharpe)} />
          <Metric
            label="Max DD"
            value={fmtPctUnsigned(trader.metrics.maxDrawdown, 1)}
            tone="negative"
          />
          <Metric
            label="Fee"
            value={`${(trader.performanceFeeShare * 100).toFixed(0)}%`}
          />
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
    tone === 'negative' ? 'text-danger/80' : tone === 'positive' ? 'text-success/80' : 'text-ink';
  return (
    <div className="contents">
      <dt className="text-[10px] font-mono uppercase tracking-[0.14em] text-ink-subtle col-start-auto self-end pb-1">
        {label}
      </dt>
      <dd className={`nums font-medium text-sm ${cls} -mt-1`} style={{ gridColumn: 'auto' }}>
        {value}
      </dd>
    </div>
  );
}
