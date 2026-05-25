// HTTP client for the Python engine service.
//
// We keep this thin and typed. The engine is the source of truth for chain
// re-derivation; everything we render about verification flows through it.

const ENGINE_URL = process.env.ENGINE_URL ?? 'http://localhost:8000';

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
