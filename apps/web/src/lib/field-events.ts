/**
 * Cross-layer events for the WebGL capital field.
 *
 * The landing page's chain tamper demo and the field never import each
 * other; they meet only through this contract, so the demo stays in the
 * landing chunk and the field stays lazily loaded. When the field is not
 * mounted (reduced motion, no WebGL, non-marketing pages) the event simply
 * has no listener.
 */

export const CHAIN_TAMPER_EVENT = 'sisul:chain-tamper';

export type ChainTamperDetail = {
  tampered: boolean;
  /** 0-based index of the forged block in the demo chain. */
  index: number;
  /** Total blocks in the demo chain. */
  count: number;
};

export function dispatchChainTamper(detail: ChainTamperDetail): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<ChainTamperDetail>(CHAIN_TAMPER_EVENT, { detail }));
}
