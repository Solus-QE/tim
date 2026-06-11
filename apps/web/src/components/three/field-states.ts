/**
 * The capital field's formations: deterministic node-position targets for
 * each named scene of the landing narrative. Pure data and pure functions;
 * the simulation (field-sim.ts) springs nodes toward whichever blend of
 * these the scroll director currently weights.
 *
 * Coordinates are world units on the z=0 plane the camera faces; `ext` is
 * the visible HALF-extent of that plane, so x in [-ext.w, ext.w] spans the
 * viewport, with deliberate overscan so the field never shows an edge.
 */

export const SCENES = ['hero', 'mechanism', 'product', 'proof', 'cta'] as const;
export type SceneName = (typeof SCENES)[number];

export type Weights = Record<SceneName, number>;

export interface Extents {
  w: number;
  h: number;
}

/** Investor nodes render cat-blue, trader nodes ember. */
export const KIND_INVESTOR = 0;
export const KIND_TRADER = 1;

/** Deterministic PRNG (mulberry32) so the field is identical run to run:
 * nothing on this site is random theater, including the decor. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Population split: investors outnumber traders, as on the marketplace. */
export function buildKinds(n: number, rng: () => number): Uint8Array {
  const kinds = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    kinds[i] = rng() < 0.58 ? KIND_INVESTOR : KIND_TRADER;
  }
  return kinds;
}

/** Where the proof scene's two clusters sit; also anchors the flow streams. */
export function clusterCenters(ext: Extents): { investor: number; trader: number } {
  return { investor: -ext.w * 0.52, trader: ext.w * 0.52 };
}

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

export function formationTargets(
  scene: SceneName,
  n: number,
  kinds: Uint8Array,
  ext: Extents,
): Float32Array {
  const rng = mulberry32(0xc0ffee ^ (SCENES.indexOf(scene) * 7919));
  const out = new Float32Array(n * 3);

  for (let i = 0; i < n; i++) {
    const kind = kinds[i]!;
    let x = 0;
    let y = 0;
    let z = 0;

    switch (scene) {
      case 'hero': {
        // Dispersed bipartite cloud; the populations lean apart slightly,
        // foreshadowing the convergence scene.
        const lean = kind === KIND_INVESTOR ? -0.12 : 0.12;
        x = (rng() * 2 - 1) * ext.w * 1.06 + lean * ext.w;
        y = (rng() * 2 - 1) * ext.h * 1.04;
        z = -5 + rng() * 7;
        break;
      }
      case 'mechanism': {
        // The hash chain: every node falls into a single file, populations
        // mixed (verification is shared truth), riding a gentle sine.
        const s = n > 1 ? i / (n - 1) : 0;
        x = (s - 0.5) * 2 * ext.w * 1.12;
        y = Math.sin(s * Math.PI * 2.2) * ext.h * 0.16 + (rng() - 0.5) * 0.35;
        z = (rng() - 0.5) * 0.8;
        break;
      }
      case 'product': {
        // Recede: the field steps far back and spreads out; the real
        // product screenshots own the foreground.
        x = (rng() * 2 - 1) * ext.w * 1.55;
        y = (rng() * 2 - 1) * ext.h * 1.4;
        z = -16 + rng() * 7;
        break;
      }
      case 'proof': {
        const centers = clusterCenters(ext);
        if (i % 9 === 0) {
          // Capital in transit: a few nodes ride the bridge arcs between
          // the clusters (the flow streams trace the same geometry).
          const q = rng();
          const arc = (rng() < 0.5 ? 1 : -1) * ext.h * (0.3 + rng() * 0.25);
          const omq = 1 - q;
          x = omq * omq * centers.investor + q * q * centers.trader;
          y = 2 * omq * q * arc;
          z = -1.5 + rng() * 1.5;
        } else {
          // Two breathing clusters: investors wider, traders denser.
          const cx = kind === KIND_INVESTOR ? centers.investor : centers.trader;
          const radius = kind === KIND_INVESTOR ? ext.h * 0.34 : ext.h * 0.26;
          const r = radius * Math.cbrt(rng());
          const theta = rng() * Math.PI * 2;
          const phi = Math.acos(2 * rng() - 1);
          x = cx + r * Math.sin(phi) * Math.cos(theta) * 1.15;
          y = r * Math.sin(phi) * Math.sin(theta) * 0.92;
          z = r * Math.cos(phi) * 0.55 - 1;
        }
        break;
      }
      case 'cta': {
        // Confluence: capital orbits strategy. Investors hold the outer
        // ring, traders the inner; the sim adds the counter-rotation.
        const ring = kind === KIND_INVESTOR ? ext.h * 0.62 : ext.h * 0.38;
        const a = i * GOLDEN_ANGLE;
        const r = ring * (0.92 + rng() * 0.16);
        x = Math.cos(a) * r * 1.18;
        y = Math.sin(a) * r * 0.86;
        z = (rng() - 0.5) * 1.6;
        break;
      }
    }

    out[i * 3] = x;
    out[i * 3 + 1] = y;
    out[i * 3 + 2] = z;
  }

  return out;
}
