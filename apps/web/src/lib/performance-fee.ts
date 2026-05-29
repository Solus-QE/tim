/**
 * High-watermark performance fee — client-side mirror of the engine's
 * authoritative Python implementation in
 * `apps/engine/engine/mirror/fees.py`. **Keep the two in sync.**
 *
 * The engine computes the exact (Decimal) fee for the mirror dashboard. This
 * TS copy exists only for display-only surfaces that already scale a curve
 * client-side and want the after-fee figures without an extra engine
 * round-trip — today, the Stress Lab investor-allocation overlay.
 *
 * Model (continuous gross high-watermark accrual): the high-watermark starts
 * at `startingEquity`; a fee accrues only on equity that sets a new high above
 * the prior peak, at `feeShare`. Never on losses, never twice for the same
 * gain. `net = gross - cumulativeFee`.
 */

export type HighWatermarkFee = {
  /** Cumulative fee at each step, aligned to the input curve. */
  cumulativeFee: number[];
  /** Gross minus cumulative fee at each step, aligned to the input curve. */
  netCurve: number[];
  totalFee: number;
  grossEnding: number;
  netEnding: number;
  grossReturn: number;
  netReturn: number;
  /** Total fee as a fraction of terminal gross profit; 0 if no profit. */
  effectiveFeeRate: number;
};

export function highWatermarkFee(
  grossCurve: number[],
  feeShare: number,
  startingEquity: number,
): HighWatermarkFee {
  let hwm = startingEquity;
  let cum = 0;
  const cumulativeFee: number[] = [];
  const netCurve: number[] = [];
  for (const g of grossCurve) {
    if (g > hwm) {
      cum += feeShare * (g - hwm);
      hwm = g;
    }
    cumulativeFee.push(cum);
    netCurve.push(g - cum);
  }
  const grossEnding = grossCurve.length > 0 ? grossCurve[grossCurve.length - 1]! : startingEquity;
  const netEnding = grossEnding - cum;
  const grossProfit = grossEnding - startingEquity;
  return {
    cumulativeFee,
    netCurve,
    totalFee: cum,
    grossEnding,
    netEnding,
    grossReturn: startingEquity > 0 ? grossEnding / startingEquity - 1 : 0,
    netReturn: startingEquity > 0 ? netEnding / startingEquity - 1 : 0,
    effectiveFeeRate: grossProfit > 0 ? cum / grossProfit : 0,
  };
}
