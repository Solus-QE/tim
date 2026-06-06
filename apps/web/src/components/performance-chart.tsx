'use client';

import { EquityScrubChart, type RangeDef, type ScrubPoint } from './equity-scrub-chart';

export type EquityPoint = ScrubPoint;

type Props = {
  points: EquityPoint[];
  startingEquity: number;
  height?: number;
  className?: string;
};

const RANGES: RangeDef[] = [
  { key: '1M', days: 30 },
  { key: '3M', days: 91 },
  { key: '6M', days: 182 },
  { key: '1Y', days: 365 },
  { key: 'ALL', days: Infinity },
];

/**
 * Public trader-profile equity curve. Apple Stocks idiom (see
 * `EquityScrubChart`): change is measured from the open of the visible window,
 * shown as dollars-and-percent. The starting-equity baseline is drawn only when
 * it sits inside the zoomed window.
 */
export function PerformanceChart({ points, startingEquity, height = 340, className }: Props) {
  return (
    <EquityScrubChart
      points={points}
      baseline={startingEquity}
      ranges={RANGES}
      changeBasis="window-open"
      deltaMode="absolute"
      showBaselineAlways={false}
      restingSubtitle={(range, hasWindow) =>
        !hasWindow ? 'all time' : `past ${range.toLowerCase()}`
      }
      hoverSubtitle={(pt) => formatDateLong(pt.at)}
      height={height}
      className={className}
      emptyMessage="No trades yet."
      ariaLabel="Equity curve"
    />
  );
}

function formatDateLong(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}
