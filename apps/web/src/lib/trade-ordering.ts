/**
 * Canonical trade ordering for the verification hash chain.
 *
 * The Python engine sorts the imported trades by the same key before it
 * builds the chain, so `chain.hashes[i]` lines up with `trade[i]`. The web
 * onboarding route re-sorts identically before it persists `chain_index`, or
 * the stored index → hash mapping would drift from what the engine signed.
 *
 * Because that ordering is load-bearing across two languages, it lives here
 * as one pure, exported function with a cross-language golden test
 * (`tests/trade-ordering.test.mjs`) instead of an inline comparator that
 * could silently diverge from the engine.
 *
 * The sort key, in order:
 *   1. `executed_at` ascending (parsed as a timestamp).
 *   2. `alpaca_exec_id` ascending (Alpaca fill IDs), with a missing/null id
 *      treated as the empty string — so an empty id sorts before any non-empty
 *      id.
 *   3. Original input index ascending — a stable tiebreak so two trades that
 *      collide on (timestamp, execId) keep their incoming order.
 */

/** Minimal shape the comparator reads. The full element type is preserved. */
export type ChainSortKey = {
  executed_at: string;
  alpaca_exec_id?: string | null;
};

/**
 * Return a new array sorted into canonical chain order. Does not mutate the
 * input. Generic over the element type so callers keep their richer trade
 * objects on the way out.
 */
export function sortTradesForChain<T extends ChainSortKey>(trades: readonly T[]): T[] {
  return [...trades]
    .map((t, originalIndex) => ({ t, originalIndex }))
    .sort((a, b) => {
      const at = new Date(a.t.executed_at).getTime();
      const bt = new Date(b.t.executed_at).getTime();
      if (at !== bt) return at - bt;
      const aid = a.t.alpaca_exec_id ?? '';
      const bid = b.t.alpaca_exec_id ?? '';
      if (aid !== bid) return aid < bid ? -1 : 1;
      return a.originalIndex - b.originalIndex;
    })
    .map(({ t }) => t);
}
