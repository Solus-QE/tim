import { prisma } from './db';
import type { TraderCardData } from '@/components/trader-card';

/** Shared loader for trader card data. Used by /marketplace, the landing
 *  teaser, and /leaderboard. One Postgres round-trip per page. */
export async function loadVerifiedTraderCards(): Promise<TraderCardData[]> {
  const rows = await prisma.traderProfile.findMany({
    where: { status: 'verified' },
    include: {
      performanceSnapshots: { orderBy: { asOf: 'desc' }, take: 1 },
    },
    orderBy: { displayName: 'asc' },
  });

  return rows.map((row): TraderCardData => {
    const snap = row.performanceSnapshots[0];
    return {
      publicSlug: row.publicSlug,
      displayName: row.displayName,
      bio: row.bio,
      isDemoSeed: row.isDemoSeed,
      performanceFeeShare: Number(row.performanceFeeShare),
      metrics: {
        totalReturn: snap?.totalReturn ? Number(snap.totalReturn) : null,
        sharpe: snap?.sharpe ? Number(snap.sharpe) : null,
        maxDrawdown: snap?.maxDrawdown ? Number(snap.maxDrawdown) : null,
        monthlyReturn: snap?.monthlyReturn ? Number(snap.monthlyReturn) : null,
        tradeCount: snap?.tradeCount ?? 0,
      },
    };
  });
}

export type SortKey = 'return' | 'sharpe' | 'drawdown' | 'name';

/** Sort traders by a key. Stable across renders so the URL drives ordering. */
export function sortTraders(traders: TraderCardData[], key: SortKey): TraderCardData[] {
  const arr = [...traders];
  const safe = (x: number | null | undefined, fallback: number) =>
    x === null || x === undefined ? fallback : x;
  switch (key) {
    case 'return':
      // High to low
      arr.sort((a, b) => safe(b.metrics.totalReturn, -Infinity) - safe(a.metrics.totalReturn, -Infinity));
      break;
    case 'sharpe':
      arr.sort((a, b) => safe(b.metrics.sharpe, -Infinity) - safe(a.metrics.sharpe, -Infinity));
      break;
    case 'drawdown':
      // Lowest drawdown (least pain) first — value is positive fraction so ascending.
      arr.sort((a, b) => safe(a.metrics.maxDrawdown, Infinity) - safe(b.metrics.maxDrawdown, Infinity));
      break;
    case 'name':
      arr.sort((a, b) => a.displayName.localeCompare(b.displayName));
      break;
  }
  return arr;
}
