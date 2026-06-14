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

export type PlatformStats = {
  verifiedTraderCount: number;
  chainTradeCount: number;
  anchorCount: number;
  /** Real count of waitlist signups (EmailSubscription rows). Honest, never
   *  manufactured. The UI only renders this as a number once it clears a
   *  meaningful floor (see WAITLIST_DISPLAY_FLOOR); below that we show a
   *  non-numeric trust band instead of a thin, unimpressive count. */
  waitlistCount: number;
  /** Slug of a real verified trader, for deep-linking the verification proof
   *  ("see a live chain"). Null when no verified trader exists yet. */
  sampleVerifiedSlug: string | null;
};

/** Below this many real signups we don't surface the waitlist number at all,
 *  a single-digit count reads as weakness, and inflating it would break the
 *  trust thesis. The non-numeric trust band stands on its own. */
export const WAITLIST_DISPLAY_FLOOR = 25;

/** Aggregate platform stats for the hero. One query each, parallelized.
 *  These are the only numbers we surface on the landing page; we never
 *  manufacture social-proof metrics that don't exist. */
export async function loadPlatformStats(): Promise<PlatformStats> {
  const [verifiedTraderCount, chainTradeCount, anchorCount, waitlistCount, firstVerified] =
    await Promise.all([
      prisma.traderProfile.count({ where: { status: 'verified' } }),
      prisma.trade.count(),
      prisma.verificationAnchor.count(),
      prisma.emailSubscription.count(),
      prisma.traderProfile.findFirst({
        where: { status: 'verified' },
        orderBy: { displayName: 'asc' },
        select: { publicSlug: true },
      }),
    ]);
  return {
    verifiedTraderCount,
    chainTradeCount,
    anchorCount,
    waitlistCount,
    sampleVerifiedSlug: firstVerified?.publicSlug ?? null,
  };
}

export type ChainTickerEntry = {
  displayName: string;
  publicSlug: string;
  rootHash: string;
  anchoredAt: Date;
  /** True once the OpenTimestamps proof carries a Bitcoin attestation. */
  confirmed: boolean;
  /** Inclusive chain index covered by the anchor (the pinned chain head). */
  tradeRangeEnd: number;
  isDemoSeed: boolean;
};

/** Latest verification anchors for the landing chain ticker: real roots,
 *  real timestamps, nothing synthesized. Verified traders only, so the
 *  landing never surfaces a slug the admin queue hasn't approved; demo rows
 *  stay labeled downstream. Returns [] (ticker renders nothing) when no
 *  anchors exist. */
export async function loadChainTicker(limit = 6): Promise<ChainTickerEntry[]> {
  const rows = await prisma.verificationAnchor.findMany({
    where: { trader: { status: 'verified' } },
    orderBy: { anchoredAt: 'desc' },
    take: limit,
    include: {
      trader: { select: { displayName: true, publicSlug: true, isDemoSeed: true } },
    },
  });
  return rows.map((row) => ({
    displayName: row.trader.displayName,
    publicSlug: row.trader.publicSlug,
    rootHash: row.rootHash,
    anchoredAt: row.anchoredAt,
    confirmed: row.confirmed,
    tradeRangeEnd: row.tradeRangeEnd,
    isDemoSeed: row.trader.isDemoSeed,
  }));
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
      // Lowest drawdown (least pain) first, value is positive fraction so ascending.
      arr.sort((a, b) => safe(a.metrics.maxDrawdown, Infinity) - safe(b.metrics.maxDrawdown, Infinity));
      break;
    case 'name':
      arr.sort((a, b) => a.displayName.localeCompare(b.displayName));
      break;
  }
  return arr;
}

export type TraderFilters = {
  /** Substring match against display name + bio (case-insensitive). */
  query?: string;
  /** Minimum 12-month total return as a fraction (0.10 = +10%). */
  minReturn?: number;
  /** Minimum Sharpe ratio. */
  minSharpe?: number;
  /** Maximum max-drawdown as a positive fraction (0.10 = at most 10% drawdown). */
  maxDrawdown?: number;
  /** Hide demo-seeded traders. */
  hideDemo?: boolean;
};

/** Apply user-driven filters to the trader list. Pure; safe to chain with sortTraders. */
export function filterTraders(traders: TraderCardData[], f: TraderFilters): TraderCardData[] {
  const q = f.query?.trim().toLowerCase() ?? '';
  return traders.filter((t) => {
    if (q) {
      const hay = `${t.displayName} ${t.bio}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    if (f.hideDemo && t.isDemoSeed) return false;
    if (f.minReturn !== undefined) {
      if (t.metrics.totalReturn === null) return false;
      if (t.metrics.totalReturn < f.minReturn) return false;
    }
    if (f.minSharpe !== undefined) {
      if (t.metrics.sharpe === null) return false;
      if (t.metrics.sharpe < f.minSharpe) return false;
    }
    if (f.maxDrawdown !== undefined) {
      if (t.metrics.maxDrawdown === null) return false;
      if (t.metrics.maxDrawdown > f.maxDrawdown) return false;
    }
    return true;
  });
}
