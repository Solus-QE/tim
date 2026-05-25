import Link from 'next/link';
import { ShieldCheck } from 'lucide-react';
import { Card } from '@/components/ui/card';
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

/**
 * Card view of a trader in the marketplace listing. Designed for scannability:
 * verification status, name, key metrics, brief bio, all on one card.
 */
export function TraderCard({ trader }: { trader: TraderCardData }) {
  return (
    <Link href={`/t/${trader.publicSlug}`} className="block group">
      <Card className="h-full transition-shadow group-hover:shadow-md">
        <div className="p-5">
          <div className="flex items-start justify-between gap-3 mb-2">
            <div>
              <h3 className="font-semibold tracking-tight text-lg leading-tight">
                {trader.displayName}
              </h3>
              <div className="flex items-center gap-2 mt-1">
                <span className="inline-flex items-center gap-1 text-xs text-success">
                  <ShieldCheck className="h-3 w-3" /> Verified
                </span>
                {trader.isDemoSeed && (
                  <span className="text-xs text-accent uppercase tracking-wider font-semibold">
                    Demo
                  </span>
                )}
              </div>
            </div>
            <div className="text-right shrink-0">
              <p className="text-xs uppercase tracking-wider text-ink-subtle">12-mo return</p>
              <p
                className={
                  'mt-0.5 font-semibold text-xl nums ' +
                  ((trader.metrics.totalReturn ?? 0) >= 0 ? 'text-success' : 'text-danger')
                }
              >
                {fmtPct(trader.metrics.totalReturn)}
              </p>
            </div>
          </div>
          <p className="text-sm text-ink-muted leading-snug line-clamp-2 mt-3 min-h-[2.5rem]">
            {trader.bio}
          </p>
          <div className="grid grid-cols-3 gap-2 mt-4 pt-3 border-t border-ink/5 text-xs">
            <Metric label="Sharpe" value={fmtRatio(trader.metrics.sharpe)} />
            <Metric
              label="Max DD"
              value={fmtPctUnsigned(trader.metrics.maxDrawdown, 1)}
              tone="negative"
            />
            <Metric
              label="Trades"
              value={trader.metrics.tradeCount.toLocaleString()}
            />
          </div>
          <div className="mt-4 flex items-center justify-between text-xs text-ink-subtle">
            <span>
              Performance fee:{' '}
              <span className="nums text-ink">
                {(trader.performanceFeeShare * 100).toFixed(0)}%
              </span>
            </span>
            <span className="text-accent group-hover:underline">View profile →</span>
          </div>
        </div>
      </Card>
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
  const cls = tone === 'negative' ? 'text-danger' : tone === 'positive' ? 'text-success' : 'text-ink';
  return (
    <div>
      <p className="uppercase tracking-wider text-ink-subtle">{label}</p>
      <p className={`mt-0.5 nums font-semibold ${cls}`}>{value}</p>
    </div>
  );
}
