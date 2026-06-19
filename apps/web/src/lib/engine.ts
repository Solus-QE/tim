// HTTP client for the Python engine service.
//
// We keep this thin and typed. The engine is the source of truth for chain
// re-derivation; everything we render about verification flows through it.

const ENGINE_URL = process.env.ENGINE_URL ?? 'http://localhost:8000';

// Fail fast on a missing engine secret in production. Without this, an
// unset env would silently fall back to a public default value and any
// caller knowing that value could mint chain builds / Alpaca imports.
function resolveEngineSecret(): string {
  const s = process.env.ENGINE_SHARED_SECRET;
  if (s && s.length > 0) return s;
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'ENGINE_SHARED_SECRET must be set in production. Generate with: ' +
        'node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))".',
    );
  }
  return 'dev_only_replace_me';
}
const ENGINE_SECRET = resolveEngineSecret();

// Per-call timeout budgets. Without these a hung engine (slow broker call,
// runaway query) hangs the web request and ties up a Vercel function slot.
// Budgets are generous, typical hot paths are sub-100ms.
const TIMEOUTS_MS = {
  verify: 5_000,
  mirror: 5_000,
  build: 15_000, // includes a network OTS call when anchoring is enabled
  stressRun: 10_000, // first cold run derives DNA + simulator pass
  stressCompare: 20_000, // up to N cold sims in one pass (DNA derived once)
  stressCustom: 10_000, // always a cold sim, custom regimes are never cached
  stressResilience: 15_000, // two sims (baseline + adversarial) per call
  stressMisc: 5_000,
  alpacaImport: 20_000, // Alpaca activities pagination
  paperOrder: 20_000, // mock is instant; the alpaca source makes one live quote call
  paperSweep: 30_000, // one sweep can touch many resting limits across desks
  paperQuotes: 8_000, // live marks for the dashboards
  paperEquityCurve: 12_000, // one batched (cached) bars fetch + curve build
} as const;

/** Engine returned a non-2xx with a `detail`. Lets BFF routes surface a 4xx
 *  (e.g. oversell) to the user while mapping 5xx to a generic 502. */
export class EngineHttpError extends Error {
  constructor(
    public readonly status: number,
    public readonly detail: string,
  ) {
    super(detail);
    this.name = 'EngineHttpError';
  }
}

async function engineErrorFrom(res: Response, label: string): Promise<EngineHttpError> {
  let detail = `${label} failed (${res.status})`;
  try {
    const body = (await res.json()) as { detail?: unknown };
    if (typeof body.detail === 'string' && body.detail) detail = body.detail;
  } catch {
    /* non-JSON body; keep the generic detail */
  }
  return new EngineHttpError(res.status, detail);
}

/**
 * fetch() wrapper that aborts after `timeoutMs` and surfaces a clear error.
 *
 * Important: the AbortController is keyed off this single call. Don't share
 * controllers across calls, a stale abort would silently kill an unrelated
 * later request.
 */
async function fetchWithTimeout(
  input: string,
  init: RequestInit & { timeoutMs: number; label: string },
): Promise<Response> {
  const { timeoutMs, label, ...rest } = init;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(input, { ...rest, signal: ctrl.signal });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error(`${label} timed out after ${timeoutMs}ms`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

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
    status?: 'stub' | 'pending' | 'bitcoin' | null;
    bitcoin_height?: number | null;
    root_matches_chain?: boolean | null;
  } | null;
  // Whether the latest anchor still commits to the recomputed root. null when
  // the trader has no anchor; false signals the chain was altered post-anchor.
  anchor_root_match?: boolean | null;
  anchor_status?: 'stub' | 'pending' | 'bitcoin' | null;
  anchor_bitcoin_height?: number | null;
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
 * Throws on non-2xx, the caller decides what to show.
 */
export async function verifyTrader(slug: string): Promise<EngineVerifyResponse> {
  const res = await fetchWithTimeout(`${ENGINE_URL}/verify/${encodeURIComponent(slug)}`, {
    // Marketplace + profile pages are public; revalidate every minute.
    next: { revalidate: 60 },
    headers: { Accept: 'application/json' },
    timeoutMs: TIMEOUTS_MS.verify,
    label: 'engine verify',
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
  // High-watermark performance fee (simulated, display-only).
  performance_fee_share: string;
  total_performance_fee: string;
  net_ending_equity: string;
  net_total_return: string;
  effective_fee_rate: string;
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
    investor_equity_net: string;
    high_watermark: string;
  }>;
};

/** Replay a trader's history into an investor's allocation. Public, it's a
 *  read-only what-if simulation, not a money-moving action. */
export async function getMirrorReplay(
  slug: string,
  allocationUsd: number,
): Promise<MirrorReplayResponse> {
  const url = `${ENGINE_URL}/mirror/${encodeURIComponent(slug)}?allocation_usd=${encodeURIComponent(
    String(allocationUsd),
  )}`;
  const res = await fetchWithTimeout(url, {
    next: { revalidate: 30 },
    headers: { Accept: 'application/json' },
    timeoutMs: TIMEOUTS_MS.mirror,
    label: 'engine mirror',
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
  alpaca_exec_id?: string;
  alpaca_account?: string;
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
 * Stateless, caller persists. Requires the engine shared secret.
 */
export async function buildChain(trades: ChainInputTrade[]): Promise<ChainBuildResponse> {
  const res = await fetchWithTimeout(`${ENGINE_URL}/chain/build`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: `Bearer ${ENGINE_SECRET}`,
    },
    body: JSON.stringify({ trades }),
    timeoutMs: TIMEOUTS_MS.build,
    label: 'engine chain build',
  });
  if (!res.ok) {
    throw new Error(`engine build_chain failed: ${res.status} ${await res.text()}`);
  }
  return (await res.json()) as ChainBuildResponse;
}

// ----- Alpaca import (Phase 1) -----------------------------------------------

export type AlpacaBackend = 'mock' | 'paper' | 'live';

export type AlpacaImportedTrade = {
  instrument: string;
  side: 'buy' | 'sell';
  qty: string;
  price: string;
  executed_at: string;
  alpaca_exec_id: string;
  alpaca_account: string;
};

export type AlpacaImportResponse = {
  backend: AlpacaBackend;
  account_id: string;
  trade_count: number;
  trades: AlpacaImportedTrade[];
};

// ----- Stress Lab v2 -------------------------------------------------------

export type StressFlavor = 'historical-calibrated' | 'synthetic' | 'shock';

export type StressRegime = {
  id: string;
  name: string;
  description: string;
  flavor: StressFlavor;
  days: number;
};

export type StressEvent = {
  day: number;
  kind: string;
  reason: string;
  equity_after: number;
  notional_after: number;
};

export type PersonaVerdictKind = 'invest' | 'consider' | 'hold' | 'caution' | 'fade';

export type PersonaVerdict = {
  persona_id: string;
  persona_name: string;
  short_label: string;
  verdict: PersonaVerdictKind;
  score: number;
  reason: string;
};

export type PersonaPanel = {
  verdicts: PersonaVerdict[];
  consensus: string;
  diversity: number;
};

export type StressRunResponse = {
  report_id: string;
  cached: boolean;
  trader_slug: string;
  chain_root: string;
  regime_id: string;
  days: number;
  results: {
    regime_id: string;
    days: number;
    equity_curve: number[];
    drawdown_curve: number[];
    notional_curve: number[];
    events: StressEvent[];
    total_return: number;
    max_drawdown: number;
    days_in_drawdown: number;
    recovery_days: number | null;
    sit_out_days: number;
    entry_count: number;
    exit_count: number;
    policy_summary: Record<string, number>;
    path_summary: { regime_id: string; name: string; description: string; flavor: StressFlavor };
    narrative: string;
  };
  trader_actual_curve: number[];
  trader_actual_total_return: number;
  narrative: string;
  generated_at: string;
  /** Investor Persona Lens, multi-archetype verdict on this run. */
  personas: PersonaPanel;
};

export type StressInterviewResponse = {
  trader_slug: string;
  regime_state: { today_return: number; realized_vol: number; drawdown_pct: number };
  action_kind: string;
  notional_delta: number;
  reason: string;
  policy_summary: Record<string, number>;
};

export async function listStressRegimes(): Promise<StressRegime[]> {
  const res = await fetchWithTimeout(`${ENGINE_URL}/stress/regimes`, {
    next: { revalidate: 300 },
    headers: { Accept: 'application/json' },
    timeoutMs: TIMEOUTS_MS.stressMisc,
    label: 'engine stress regimes',
  });
  if (!res.ok) {
    throw new Error(`engine stress regimes failed: ${res.status} ${await res.text()}`);
  }
  return (await res.json()) as StressRegime[];
}

export async function runStress(opts: {
  traderSlug: string;
  regimeId: string;
}): Promise<StressRunResponse> {
  const res = await fetchWithTimeout(`${ENGINE_URL}/stress/run`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      trader_slug: opts.traderSlug,
      regime_id: opts.regimeId,
    }),
    cache: 'no-store',
    timeoutMs: TIMEOUTS_MS.stressRun,
    label: 'engine stress run',
  });
  if (!res.ok) {
    throw new Error(`engine stress run failed: ${res.status} ${await res.text()}`);
  }
  return (await res.json()) as StressRunResponse;
}

// ----- Stress Lab: custom (user-defined) regime ----------------------------

/** A user-defined synthetic regime run. Same `results` shape as `runStress`,
 *  but ephemeral on the engine, built from the supplied parameters, simulated,
 *  and returned without persisting (so there's no report_id / cached flag). */
export type StressCustomResponse = {
  trader_slug: string;
  chain_root: string;
  regime_id: string;
  name: string;
  description: string;
  days: number;
  results: StressRunResponse['results'];
  trader_actual_curve: number[];
  trader_actual_total_return: number;
  narrative: string;
  personas: PersonaPanel;
  generated_at: string;
};

/**
 * Run the trader's behavioral policy against a regime the viewer defines
 * (annualized drift + vol + optional one-day shocks). Deterministic and
 * ephemeral, the engine clamps the parameters into a safe range, builds the
 * path, simulates, and returns; nothing is stored. Public, like the other
 * stress reads.
 */
export async function runCustomStress(opts: {
  traderSlug: string;
  mu: number;
  sigma: number;
  days: number;
  shocks?: { day: number; magnitude: number }[];
  name?: string;
  description?: string;
}): Promise<StressCustomResponse> {
  const res = await fetchWithTimeout(`${ENGINE_URL}/stress/custom`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      trader_slug: opts.traderSlug,
      mu: opts.mu,
      sigma: opts.sigma,
      days: opts.days,
      shocks: (opts.shocks ?? []).map((s) => ({ day: s.day, magnitude: s.magnitude })),
      name: opts.name ?? null,
      description: opts.description ?? null,
    }),
    cache: 'no-store',
    timeoutMs: TIMEOUTS_MS.stressCustom,
    label: 'engine stress custom',
  });
  if (!res.ok) {
    throw new Error(`engine stress custom failed: ${res.status} ${await res.text()}`);
  }
  return (await res.json()) as StressCustomResponse;
}

// ----- Stress Lab: adversarial resilience ----------------------------------

/** How much of a strategy's edge survives a playbook-aware competitor that
 *  fades its fills. `resilience_score` is the 0-100 share of edge retained, or
 *  null when the policy makes no meaningful profit in this regime to tax. */
export type StressResilienceResponse = {
  trader_slug: string;
  chain_root: string;
  regime_id: string;
  regime_name: string;
  resilience_score: number | null;
  baseline_return: number;
  adversarial_return: number;
  cost_drag: number;
  fill_count: number;
  stop_exit_count: number;
  baseline_curve: number[];
  adversarial_curve: number[];
  narrative: string;
  generated_at: string;
};

/**
 * Assess adversarial resilience for one curated regime: a baseline run vs a run
 * against an execution-cost adversary. Deterministic and ephemeral (two sims,
 * nothing stored). Public, like the other stress reads.
 */
export async function assessResilience(opts: {
  traderSlug: string;
  regimeId: string;
}): Promise<StressResilienceResponse> {
  const res = await fetchWithTimeout(`${ENGINE_URL}/stress/resilience`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ trader_slug: opts.traderSlug, regime_id: opts.regimeId }),
    cache: 'no-store',
    timeoutMs: TIMEOUTS_MS.stressResilience,
    label: 'engine stress resilience',
  });
  if (!res.ok) {
    throw new Error(`engine stress resilience failed: ${res.status} ${await res.text()}`);
  }
  return (await res.json()) as StressResilienceResponse;
}

// ----- Stress Lab: multi-regime comparison ---------------------------------

/** One regime's compact result inside a comparison. Equity curve included so
 *  the UI can overlay every regime on one axis; drawdown/notional live on the
 *  deep single-regime view. */
export type StressCompareEntry = {
  regime_id: string;
  name: string;
  description: string;
  flavor: StressFlavor;
  days: number;
  total_return: number;
  max_drawdown: number;
  days_in_drawdown: number;
  recovery_days: number | null;
  sit_out_days: number;
  entry_count: number;
  exit_count: number;
  equity_curve: number[];
  panel_diversity: number;
  panel_consensus: string;
  cached: boolean;
};

export type StressCompareResponse = {
  trader_slug: string;
  chain_root: string;
  sim_start_equity: number;
  trader_actual_curve: number[];
  trader_actual_total_return: number;
  regimes: StressCompareEntry[];
  generated_at: string;
};

/**
 * Compare a trader's behavioral policy across several regimes in one call.
 * The engine derives the DNA once and serves each regime from cache after its
 * first run, so this is far cheaper than N separate `runStress` calls.
 *
 * `regimeIds` omitted ⇒ compare the full curated library.
 */
export async function compareStress(opts: {
  traderSlug: string;
  regimeIds?: string[];
}): Promise<StressCompareResponse> {
  const res = await fetchWithTimeout(`${ENGINE_URL}/stress/compare`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      trader_slug: opts.traderSlug,
      regime_ids: opts.regimeIds ?? null,
    }),
    cache: 'no-store',
    timeoutMs: TIMEOUTS_MS.stressCompare,
    label: 'engine stress compare',
  });
  if (!res.ok) {
    throw new Error(`engine stress compare failed: ${res.status} ${await res.text()}`);
  }
  return (await res.json()) as StressCompareResponse;
}

export async function interviewPolicy(opts: {
  traderSlug: string;
  todayReturn: number;
  realizedVol?: number;
  drawdownPct?: number;
}): Promise<StressInterviewResponse> {
  const res = await fetchWithTimeout(`${ENGINE_URL}/stress/interview`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      trader_slug: opts.traderSlug,
      today_return: opts.todayReturn,
      realized_vol: opts.realizedVol ?? 0.012,
      drawdown_pct: opts.drawdownPct ?? 0,
    }),
    cache: 'no-store',
    timeoutMs: TIMEOUTS_MS.stressMisc,
    label: 'engine stress interview',
  });
  if (!res.ok) {
    throw new Error(`engine stress interview failed: ${res.status} ${await res.text()}`);
  }
  return (await res.json()) as StressInterviewResponse;
}

/**
 * Pull executions for a trader's Alpaca account through the engine.
 *
 * The engine decides which backend serves the request (mock by default,
 * paper when ALPACA_BACKEND=paper and API keys are configured). The web
 * never talks to Alpaca directly, the engine isolates that surface.
 *
 * Requires the engine shared secret, so this is server-side only.
 */
export async function importFromAlpaca(opts: {
  accountId?: string;
  days?: number;
  backend?: AlpacaBackend;
}): Promise<AlpacaImportResponse> {
  const res = await fetchWithTimeout(`${ENGINE_URL}/alpaca/import`, {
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
    // Alpaca import isn't cacheable (account state changes constantly).
    cache: 'no-store',
    timeoutMs: TIMEOUTS_MS.alpacaImport,
    label: 'engine alpaca import',
  });
  if (!res.ok) {
    throw new Error(`engine alpaca import failed: ${res.status} ${await res.text()}`);
  }
  return (await res.json()) as AlpacaImportResponse;
}

// ----- Paper trading (Alpaca-data-priced desk + mirror) ------------------------

export type PaperPriceSource = 'mock' | 'alpaca';

export type PaperFillOut = {
  account_id: string;
  symbol: string;
  side: 'buy' | 'sell';
  qty: string;
  price: string;
  realized_pnl_usd: string;
};

export type PaperOrderResponse = {
  trader_slug: string;
  symbol: string;
  side: 'buy' | 'sell';
  type: 'market' | 'limit';
  // market -> "filled"; limit -> "pending" (the sweep fills it later).
  status: 'filled' | 'pending';
  source: PaperPriceSource;
  // Present on a market fill; null for an accepted (pending) limit.
  fill_price: string | null;
  trader_fill: PaperFillOut | null;
  mirror_fills: PaperFillOut[];
  mirror_count: number;
};

/**
 * Submit a trader's PAPER desk order. A market order fills now at the live
 * Alpaca quote (mock by default) plus randomized slippage and is mirrored into
 * every active investor account; a limit order returns `pending` for the BFF to
 * persist (the sweep fills it later). PAPER ONLY - no broker order is placed.
 *
 * The result is pure compute; the caller (a BFF route) persists it. Requires the
 * engine shared secret, so this is server-side only. Throws `EngineHttpError` on
 * a 4xx (oversell, insufficient funds, liquidity, market closed) so the route
 * can surface the message.
 */
export async function placePaperOrder(opts: {
  traderSlug: string;
  symbol: string;
  side: 'buy' | 'sell';
  type: 'market' | 'limit';
  qty: string;
  limitPrice?: string | null;
}): Promise<PaperOrderResponse> {
  const res = await fetchWithTimeout(`${ENGINE_URL}/paper/order`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: `Bearer ${ENGINE_SECRET}`,
    },
    body: JSON.stringify({
      trader_slug: opts.traderSlug,
      symbol: opts.symbol,
      side: opts.side,
      type: opts.type,
      qty: opts.qty,
      limit_price: opts.limitPrice ?? null,
    }),
    cache: 'no-store',
    timeoutMs: TIMEOUTS_MS.paperOrder,
    label: 'engine paper order',
  });
  if (!res.ok) {
    throw await engineErrorFrom(res, 'engine paper order');
  }
  return (await res.json()) as PaperOrderResponse;
}

export type PaperSweepDecision = {
  order_id: string;
  account_id: string;
  trader_slug: string;
  symbol: string;
  side: 'buy' | 'sell';
  action: 'fill' | 'skip' | 'reject';
  reason: string | null;
  fill_price: string | null;
  trader_fill: PaperFillOut | null;
  mirror_fills: PaperFillOut[];
};

export type PaperSweepResponse = {
  source: PaperPriceSource;
  market_open: boolean;
  decisions: PaperSweepDecision[];
};

/**
 * Check resting limit orders against live quotes and return fill/skip/reject
 * decisions for the BFF to persist. Requires the engine shared secret.
 */
export async function sweepPaperLimits(opts?: {
  traderSlug?: string;
  maxOrders?: number;
}): Promise<PaperSweepResponse> {
  const res = await fetchWithTimeout(`${ENGINE_URL}/paper/sweep`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: `Bearer ${ENGINE_SECRET}`,
    },
    body: JSON.stringify({
      trader_slug: opts?.traderSlug ?? null,
      max_orders: opts?.maxOrders ?? 200,
    }),
    cache: 'no-store',
    timeoutMs: TIMEOUTS_MS.paperSweep,
    label: 'engine paper sweep',
  });
  if (!res.ok) {
    throw await engineErrorFrom(res, 'engine paper sweep');
  }
  return (await res.json()) as PaperSweepResponse;
}

export type PaperQuote = {
  symbol: string;
  price: string;
  day_volume: string;
  prev_close: string | null;
};

export type PaperQuotesResponse = {
  source: PaperPriceSource;
  market_open: boolean;
  quotes: Record<string, PaperQuote>;
};

/**
 * Live snapshots to mark desk + mirror positions at the current price
 * (real-time unrealized PnL). Requires the engine shared secret, so paid market
 * data never leaves the server. An empty symbol list short-circuits.
 */
export async function getPaperQuotes(symbols: string[]): Promise<PaperQuotesResponse> {
  if (symbols.length === 0) {
    return { source: 'mock', market_open: true, quotes: {} };
  }
  const res = await fetchWithTimeout(`${ENGINE_URL}/paper/quotes`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: `Bearer ${ENGINE_SECRET}`,
    },
    body: JSON.stringify({ symbols }),
    cache: 'no-store',
    timeoutMs: TIMEOUTS_MS.paperQuotes,
    label: 'engine paper quotes',
  });
  if (!res.ok) {
    throw await engineErrorFrom(res, 'engine paper quotes');
  }
  return (await res.json()) as PaperQuotesResponse;
}

export type PaperEquityCurvePoint = { at: string; equity: number };

export type PaperEquityCurveResponse = {
  source: PaperPriceSource;
  points: PaperEquityCurvePoint[];
};

export type PaperEquityCurveFill = {
  symbol: string;
  side: 'buy' | 'sell';
  qty: number;
  price: number;
  filledAt: string;
};

/**
 * Build a dynamic, evenly-spaced equity curve for one paper account: the engine
 * fetches historical bars for the account's symbols (one batched, cached call)
 * and marks the portfolio at each bar. Requires the engine shared secret.
 * Returns an empty curve when there are no fills; the caller falls back to the
 * per-fill curve on error.
 */
export async function getPaperEquityCurve(opts: {
  startingEquity: number;
  fills: PaperEquityCurveFill[];
}): Promise<PaperEquityCurveResponse> {
  if (opts.fills.length === 0) {
    return { source: 'mock', points: [] };
  }
  const res = await fetchWithTimeout(`${ENGINE_URL}/paper/equity-curve`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: `Bearer ${ENGINE_SECRET}`,
    },
    body: JSON.stringify({
      starting_equity: opts.startingEquity,
      fills: opts.fills.map((f) => ({
        symbol: f.symbol,
        side: f.side,
        qty: f.qty,
        price: f.price,
        filled_at: f.filledAt,
      })),
    }),
    cache: 'no-store',
    timeoutMs: TIMEOUTS_MS.paperEquityCurve,
    label: 'engine paper equity curve',
  });
  if (!res.ok) {
    throw await engineErrorFrom(res, 'engine paper equity curve');
  }
  return (await res.json()) as PaperEquityCurveResponse;
}
