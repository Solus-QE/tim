/**
 * Money-safe scaling of a paper trader desk's fill history into a new investor
 * mirror account, used when an investor opens a paper mirror mid-stream.
 *
 * Why this exists: the paper sim's thesis (and the historical `/mirror` replay)
 * is that an investor mirror is *exactly proportional* to the desk, the
 * investor's ledger equals the desk's ledger times their ratio, from inception.
 * The engine's `compute_order` (apps/engine/engine/paper/sim.py) relies on that
 * invariant: it scales each new order's qty by the ratio and books the mirror's
 * realized PnL as `trader_realized * ratio` rather than re-running FIFO. That is
 * only correct if the mirror already holds `ratio x desk` when the order lands.
 *
 * A mirror created with an empty ledger on a desk that already has open
 * positions violates the invariant: its realized PnL stops reconciling with its
 * own cash/positions, and a later proportional sell can exceed what it holds.
 * Seeding the new mirror with the desk's prior fills (scaled) restores the
 * invariant so every downstream number derived in `lib/paper.ts` ties out.
 *
 * Quantization matches the engine exactly (`_QTY_8DP` / `_USD_2DP`,
 * ROUND_HALF_EVEN) so a seeded ledger is what `compute_order` would have
 * produced fill-by-fill had the investor been mirroring all along.
 */
import { Prisma } from '@tim/db';

const QTY_DP = 8;
const USD_DP = 2;
const ROUNDING = Prisma.Decimal.ROUND_HALF_EVEN;

type Side = 'buy' | 'sell';
// `paper` is a retired legacy value kept only for pre-existing demo rows; new
// fills are mock|alpaca. Seeding copies a desk fill's source through unchanged.
type Source = 'mock' | 'alpaca' | 'massive' | 'paper';

/**
 * The mirror ratio for an investor paper account: paper allocation over the
 * desk's starting equity. Mirrors `ratio = investor_start / desk_start` in
 * engine/paper/sim.py.
 */
export function mirrorRatio(
  allocationUsd: Prisma.Decimal | string | number,
  deskStartingEquity: Prisma.Decimal | string | number,
): Prisma.Decimal {
  const desk = new Prisma.Decimal(deskStartingEquity);
  if (desk.lessThanOrEqualTo(0)) return new Prisma.Decimal(0);
  return new Prisma.Decimal(allocationUsd).div(desk);
}

export type DeskFillForSeed = {
  id: string;
  symbol: string;
  side: Side;
  qty: Prisma.Decimal;
  price: Prisma.Decimal;
  realizedPnlUsd: Prisma.Decimal;
  filledAt: Date;
  source: Source;
};

export type MirrorSeedFill = {
  symbol: string;
  side: Side;
  qty: Prisma.Decimal;
  price: Prisma.Decimal;
  realizedPnlUsd: Prisma.Decimal;
  filledAt: Date;
  source: Source;
  originFillId: string;
};

/**
 * Scale one desk fill into the proportional mirror fill an investor with the
 * given ratio would have received. Price and timestamp are preserved (identical
 * prices is what makes the mirror exactly proportional); qty and realized PnL
 * are scaled and quantized to match the engine.
 */
export function scaleDeskFillToMirror(
  fill: DeskFillForSeed,
  ratio: Prisma.Decimal,
): MirrorSeedFill {
  return {
    symbol: fill.symbol,
    side: fill.side,
    qty: fill.qty.mul(ratio).toDecimalPlaces(QTY_DP, ROUNDING),
    price: fill.price,
    realizedPnlUsd: fill.realizedPnlUsd.mul(ratio).toDecimalPlaces(USD_DP, ROUNDING),
    filledAt: fill.filledAt,
    source: fill.source,
    originFillId: fill.id,
  };
}

/** Scale a desk's whole fill history into the seed ledger for a new mirror. */
export function seedMirrorFills(
  deskFills: DeskFillForSeed[],
  ratio: Prisma.Decimal,
): MirrorSeedFill[] {
  return deskFills.map((f) => scaleDeskFillToMirror(f, ratio));
}
