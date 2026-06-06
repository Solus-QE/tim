'use client';

import { EquityScrubChart, type RangeDef, type ScrubPoint } from './equity-scrub-chart';

export type PaperEquityChartPoint = ScrubPoint;

type Props = {
  points: PaperEquityChartPoint[];
  /** Starting equity, drawn as the dashed zero-return baseline. */
  baseline: number;
  height?: number;
};

const RANGES: RangeDef[] = [
  { key: '1D', days: 1 },
  { key: '1W', days: 7 },
  { key: '1M', days: 30 },
  { key: '3M', days: 91 },
  { key: 'ALL', days: Infinity },
];

/**
 * Paper-account equity curve. Apple Stocks idiom (see `EquityScrubChart`):
 * change is measured against the starting equity (percent only), and that
 * baseline is always drawn so gains/losses read at a glance. PAPER SIMULATION.
 */
export function PaperEquityChart({ points, baseline, height = 280 }: Props) {
  return (
    <EquityScrubChart
      points={points}
      baseline={baseline}
      ranges={RANGES}
      changeBasis="baseline"
      deltaMode="percent"
      showBaselineAlways
      restingSubtitle={() => 'vs. starting equity'}
      hoverSubtitle={(pt) => formatDateLong(pt.at)}
      height={height}
      emptyMessage="No fills yet, place an order to start the curve."
      ariaLabel="Paper account equity over time"
    />
  );
}

function formatDateLong(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}
