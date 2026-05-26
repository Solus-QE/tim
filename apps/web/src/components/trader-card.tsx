import Link from 'next/link';
import { ShieldCheck } from 'lucide-react';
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
      <div className="h-full rounded-xl border border-line bg-canvas-card p-5 transition-all duration-200 hover:border-accent/30 hover:bg-canvas-card hover:shadow-glow-sm hover:-translate-y-0.5">
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="min-w-0">
            <h3 className="font-semibold tracking-tight text-lg leading-tight text-ink truncate">
              {trader.displayName}
            </h3>
            <div className="flex items-center gap-2 mt-1.5">
              <span className="inline-flex items-center gap-1 text-[10px] uppercase tracking-wider text-success/90 font-medium">
                <ShieldCheck className="h-3 w-3" /> Verified
              </span>
              {trader.isDemoSeed && (
                <span className="text-[10px] text-warn uppercase tracking-wider font-semibold">
                  Demo
                </span>
              )}
            </div>
          </div>
          <div className="text-right shrink-0">
            <p className="text-[10px] uppercase tracking-wider text-ink-subtle">12-mo</p>
            <p
              className={
                'mt-0.5 font-semibold text-xl nums ' +
                (ret >= 0 ? 'text-success' : 'text-danger')
              }
            >
              {fmtPct(trader.metrics.totalReturn)}
            </p>
          </div>
        </div>
        <p className="text-sm text-ink-muted leading-snug line-clamp-2 min-h-[2.5rem]">
          {trader.bio}
        </p>
        <div className="grid grid-cols-3 gap-2 mt-5 pt-4 border-t border-line text-xs">
          <Metric label="Sharpe" value={fmtRatio(trader.metrics.sharpe)} />
          <Metric
            label="Max DD"
            value={fmtPctUnsigned(trader.metrics.maxDrawdown, 1)}
            tone="negative"
          />
          <Metric label="Trades" value={trader.metrics.tradeCount.toLocaleString()} />
        </div>
        <div className="mt-4 flex items-center justify-between text-xs text-ink-subtle">
          <span>
            Fee:{' '}
            <span className="nums text-ink-muted">
              {(trader.performanceFeeShare * 100).toFixed(0)}%
            </span>
          </span>
          <span className="text-accent group-hover:underline">View profile →</span>
        </div>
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
      <p className="uppercase tracking-wider text-ink-subtle text-[10px]">{label}</p>
      <p className={`mt-0.5 nums font-semibold ${cls}`}>{value}</p>
    </div>
  );
}
