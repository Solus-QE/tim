// HTTP client for the Python engine service.
//
// We keep this thin and typed. The engine is the source of truth for chain
// re-derivation; everything we render about verification flows through it.

const ENGINE_URL = process.env.ENGINE_URL ?? 'http://localhost:8000';
const ENGINE_SECRET = process.env.ENGINE_SHARED_SECRET ?? 'dev_only_replace_me';

export type EngineVerifyResponse = {
  trader_slug: string;
  is_valid: boolean;
  chain_length: number;
  root_hash: string;
  first_mismatch_index: number | null;
  latest_anchor: {
    root_hash: string;
    trade_range_start: number;
    trade_range_end: number;
    anchored_at: string;
    confirmed: boolean;
  } | null;
  trades: Array<{
    chain_index: number;
    instrument: string;
    side: 'buy' | 'sell';
    qty: string;
    price: string;
    executed_at: string;
    hash: string;
  }>;
};

/**
 * Re-derives a trader's chain through the engine and returns the result.
 * Throws on non-2xx — the caller decides what to show.
 */
export async function verifyTrader(slug: string): Promise<EngineVerifyResponse> {
  const res = await fetch(`${ENGINE_URL}/verify/${encodeURIComponent(slug)}`, {
    // Marketplace + profile pages are public; revalidate every minute.
    next: { revalidate: 60 },
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error(`engine verify failed: ${res.status} ${await res.text()}`);
  }
  return (await res.json()) as EngineVerifyResponse;
}

export type MirrorReplayResponse = {
  trader_slug: string;
  trader_starting_equity: string;
  allocation_usd: string;
  mirror_ratio: string;
  ending_investor_equity: string;
  total_return: string;
  total_pnl_investor: string;
  trader_total_return: string;
  trades: Array<{
    chain_index: number;
    instrument: string;
    side: 'buy' | 'sell';
    trader_qty: string;
    investor_qty: string;
    price: string;
    executed_at: string;
    realized_pnl_investor: string;
  }>;
  curve: Array<{
    at: string;
    trader_equity: string;
    investor_equity: string;
    cumulative_pnl_investor: string;
  }>;
};

/** Replay a trader's history into an investor's allocation. Public — it's a
 *  read-only what-if simulation, not a money-moving action. */
export async function getMirrorReplay(
  slug: string,
  allocationUsd: number,
): Promise<MirrorReplayResponse> {
  const url = `${ENGINE_URL}/mirror/${encodeURIComponent(slug)}?allocation_usd=${encodeURIComponent(
    String(allocationUsd),
  )}`;
  const res = await fetch(url, {
    next: { revalidate: 30 },
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error(`engine mirror failed: ${res.status} ${await res.text()}`);
  }
  return (await res.json()) as MirrorReplayResponse;
}

export type ChainInputTrade = {
  instrument: string;
  side: 'buy' | 'sell';
  qty: string;
  price: string;
  executed_at: string;
  ibkr_exec_id?: string;
  ibkr_account?: string;
};

export type ChainBuildHash = {
  chain_index: number;
  prev_hash: string;
  hash: string;
};

export type ChainBuildResponse = {
  chain_length: number;
  root_hash: string;
  hashes: ChainBuildHash[];
  metrics: {
    total_return: string;
    monthly_return: string | null;
    sharpe: string | null;
    sortino: string | null;
    max_drawdown: string;
    win_rate: string | null;
    ending_equity: string;
    trade_count: number;
  };
  anchor_proof_b64: string;
  anchor_confirmed: boolean;
};

/**
 * Compute the hash chain + metrics + anchor for a list of trades.
 * Stateless — caller persists. Requires the engine shared secret.
 */
export async function buildChain(trades: ChainInputTrade[]): Promise<ChainBuildResponse> {
  const res = await fetch(`${ENGINE_URL}/chain/build`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: `Bearer ${ENGINE_SECRET}`,
    },
    body: JSON.stringify({ trades }),
  });
  if (!res.ok) {
    throw new Error(`engine build_chain failed: ${res.status} ${await res.text()}`);
  }
  return (await res.json()) as ChainBuildResponse;
}

// ----- IBKR import (Phase 1) -------------------------------------------------

export type IBKRBackend = 'mock' | 'sandbox' | 'live';

export type IBKRImportedTrade = {
  instrument: string;
  side: 'buy' | 'sell';
  qty: string;
  price: string;
  executed_at: string;
  ibkr_exec_id: string;
  ibkr_account: string;
};

export type IBKRImportResponse = {
  backend: IBKRBackend;
  account_id: string;
  trade_count: number;
  trades: IBKRImportedTrade[];
};

// ----- Stress Lab (Phase 5a) ----------------------------------------------

export type StressRegime = {
  id: string;
  name: string;
  description: string;
  flavor: 'crash' | 'bull' | 'sideways' | 'vol-spike';
};

export type StressRunResponse = {
  report_id: string;
  cached: boolean;
  trader_slug: string;
  regime_id: string;
  chain_root: string;
  path_count: number;
  days: number;
  results: {
    regime_id: string;
    path_count: number;
    days: number;
    median_equity: number[];
    p10_equity: number[];
    p90_equity: number[];
    median_total_return: number;
    p10_total_return: number;
    p90_total_return: number;
    median_max_drawdown: number;
    worst_max_drawdown: number;
    median_recovery_days: number | null;
    win_path_fraction: number;
    sample_paths: number[][];
    summary: string;
  };
  summary: string;
  generated_at: string;
};

/** List the curated regime library. Public; rebuilt on every engine boot. */
export async function listStressRegimes(): Promise<StressRegime[]> {
  const res = await fetch(`${ENGINE_URL}/stress/regimes`, {
    next: { revalidate: 300 },
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error(`engine stress regimes failed: ${res.status} ${await res.text()}`);
  }
  return (await res.json()) as StressRegime[];
}

/** Run a stress simulation. Cached server-side by (trader, regime, chain_root). */
export async function runStress(opts: {
  traderSlug: string;
  regimeId: string;
  pathCount?: number;
  days?: number;
  baseSeed?: number;
}): Promise<StressRunResponse> {
  const res = await fetch(`${ENGINE_URL}/stress/run`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      trader_slug: opts.traderSlug,
      regime_id: opts.regimeId,
      path_count: opts.pathCount ?? 200,
      days: opts.days ?? 252,
      base_seed: opts.baseSeed ?? 0,
    }),
    // Don't cache at the fetch layer — the engine already caches by content.
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error(`engine stress run failed: ${res.status} ${await res.text()}`);
  }
  return (await res.json()) as StressRunResponse;
}

/**
 * Pull executions for a trader's IBKR account through the engine.
 *
 * The engine decides which backend serves the request (mock by default,
 * sandbox when IBKR_BACKEND=sandbox and TWS/Gateway is running). The web
 * never talks to IBKR directly — the engine isolates that surface.
 *
 * Requires the engine shared secret, so this is server-side only.
 */
export async function importFromIBKR(opts: {
  accountId?: string;
  days?: number;
  backend?: IBKRBackend;
}): Promise<IBKRImportResponse> {
  const res = await fetch(`${ENGINE_URL}/ibkr/import`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: `Bearer ${ENGINE_SECRET}`,
    },
    body: JSON.stringify({
      account_id: opts.accountId ?? null,
      days: opts.days ?? 90,
      backend: opts.backend ?? null,
    }),
    // IBKR import isn't cacheable (account state changes constantly).
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error(`engine ibkr import failed: ${res.status} ${await res.text()}`);
  }
  return (await res.json()) as IBKRImportResponse;
}
