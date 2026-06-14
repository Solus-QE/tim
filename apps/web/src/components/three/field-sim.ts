import {
  SCENES,
  buildKinds,
  formationTargets,
  mulberry32,
  KIND_TRADER,
  type Extents,
  type SceneName,
  type Weights,
} from './field-states';

export interface PointerState {
  x: number;
  y: number;
  active: boolean;
}

// Forward half-neighborhood for the spatial hash so each pair is visited
// exactly once: own cell (forward indices only), right, and the three cells
// below.
const NEIGHBOR_X = [0, 1, -1, 0, 1];
const NEIGHBOR_Y = [0, 0, 1, 1, 1];

const MAX_LINKS_PER_NODE = 3;

/**
 * CPU simulation behind the capital field. Owns the node state and the
 * spatial-hash link pass; renders nothing. The scene (field-scene.tsx) wires
 * `positions` straight into a THREE buffer attribute, so stepping the sim IS
 * updating the GPU buffer.
 */
export class FieldSim {
  readonly count: number;
  readonly kinds: Uint8Array;
  readonly seeds: Float32Array;
  readonly positions: Float32Array;
  private readonly velocities: Float32Array;
  private readonly springs: Float32Array;
  private readonly blended: Float32Array;
  private targets: Record<SceneName, Float32Array>;
  private ext: Extents;

  constructor(count: number, ext: Extents, seed = 0x5150) {
    this.count = count;
    this.ext = ext;
    const rng = mulberry32(seed);
    this.kinds = buildKinds(count, rng);
    this.seeds = new Float32Array(count);
    this.springs = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      this.seeds[i] = rng();
      this.springs[i] = 1.4 + rng() * 1.3;
    }
    this.targets = this.buildTargets(ext);
    this.positions = Float32Array.from(this.targets.hero);
    this.velocities = new Float32Array(count * 3);
    this.blended = new Float32Array(count * 3);
  }

  private buildTargets(ext: Extents): Record<SceneName, Float32Array> {
    const targets = {} as Record<SceneName, Float32Array>;
    for (const scene of SCENES) {
      targets[scene] = formationTargets(scene, this.count, this.kinds, ext);
    }
    return targets;
  }

  /** Recompute all formation targets for a new viewport size. */
  setExtents(ext: Extents): void {
    this.ext = ext;
    this.targets = this.buildTargets(ext);
  }

  step(
    dt: number,
    t: number,
    weights: Weights,
    pointer: PointerState,
    fracture = 0,
    fractureAt = 0,
  ): void {
    const n = this.count;
    const pos = this.positions;
    const vel = this.velocities;
    const tgt = this.blended;
    const invN = n > 1 ? 1 / (n - 1) : 0;

    // Normalized blend of formation targets; the director's tweens sit
    // mid-crossfade most of the time, so the weight vector rarely sums to 1.
    let sum = 0;
    for (const s of SCENES) sum += Math.max(0, weights[s]);
    const inv = sum > 1e-4 ? 1 / sum : 0;
    tgt.fill(0);
    for (const s of SCENES) {
      const w = Math.max(0, weights[s]) * inv;
      if (w < 1e-3) continue;
      const f = this.targets[s];
      for (let j = 0; j < n * 3; j++) tgt[j]! += f[j]! * w;
    }

    // The chain wants a crisp line and convergence likes calm, so the
    // organic drift fades as those weights rise.
    const drift = 0.55 * Math.max(0, 1 - 0.85 * weights.mechanism - 0.3 * weights.proof);
    const swirl = weights.cta * 0.7;
    const damp = Math.exp(-3.1 * dt);
    const pointerRadius = this.ext.h * 0.55;
    const pointerStrength = 26;

    for (let i = 0; i < n; i++) {
      const ix = i * 3;
      const iy = ix + 1;
      const iz = ix + 2;
      const seed = this.seeds[i]! * Math.PI * 2;
      const k = this.springs[i]!;

      let vx = vel[ix]! + (tgt[ix]! - pos[ix]!) * k * dt;
      let vy = vel[iy]! + (tgt[iy]! - pos[iy]!) * k * dt;
      let vz = vel[iz]! + (tgt[iz]! - pos[iz]!) * k * dt;

      // Chain fracture (tamper demo): everything downstream of the forged
      // block sags off the line and shivers; upstream stays verified-calm.
      // The scene gates `fracture` by the mechanism weight, so this is inert
      // outside the chain formation.
      if (fracture > 1e-3) {
        const s = i * invN;
        if (s >= fractureAt) {
          const down = Math.min(1, (s - fractureAt) * 3 + 0.3);
          vy -= fracture * down * this.ext.h * 0.18 * k * dt;
          vy += Math.sin(t * 11 + seed * 17) * fracture * 2.4 * dt;
          vx += Math.sin(t * 13 + seed * 23) * fracture * 1.4 * dt;
        }
      }

      // Flow-field drift: a cheap sine field, organic enough at this scale.
      vx += Math.sin(pos[iy]! * 0.33 + t * 0.5 + seed) * drift * dt;
      vy += Math.sin(pos[ix]! * 0.29 - t * 0.42 + seed * 2) * drift * dt;
      vz += Math.sin((pos[ix]! + pos[iy]!) * 0.2 + t * 0.3 + seed) * drift * 0.4 * dt;

      // Confluence counter-rotation: traders orbit one way, investors the
      // other, around the shared center.
      if (swirl > 1e-3) {
        const r = Math.hypot(pos[ix]!, pos[iy]!);
        if (r > 1e-3) {
          const dir = this.kinds[i] === KIND_TRADER ? 1 : -1;
          vx += (-pos[iy]! / r) * swirl * dir * dt * 2.2;
          vy += (pos[ix]! / r) * swirl * dir * dt * 2.2;
        }
      }

      // Pointer gravity: nodes lean toward the cursor, harder when close.
      if (pointer.active) {
        const dx = pointer.x - pos[ix]!;
        const dy = pointer.y - pos[iy]!;
        const d = Math.hypot(dx, dy);
        if (d < pointerRadius && d > 1e-3) {
          const f = (1 - d / pointerRadius) ** 2 * pointerStrength * dt;
          vx += (dx / d) * f;
          vy += (dy / d) * f;
        }
      }

      vx *= damp;
      vy *= damp;
      vz *= damp;
      vel[ix] = vx;
      vel[iy] = vy;
      vel[iz] = vz;
      pos[ix] = pos[ix]! + vx * dt;
      pos[iy] = pos[iy]! + vy * dt;
      pos[iz] = pos[iz]! + vz * dt;
    }
  }

  /**
   * Rebuild the link segment buffer: connect nodes within linkDist of each
   * other using a spatial hash on x/y (linking in 2D reads cleaner than 3D
   * at this depth). Segments brighten near the pointer. Returns the number
   * of links written.
   */
  links(
    outPositions: Float32Array,
    outAlphas: Float32Array,
    outBreaks: Float32Array,
    maxLinks: number,
    linkDist: number,
    pointer: PointerState,
    fracture = 0,
    fractureAt = 0,
  ): number {
    const n = this.count;
    const pos = this.positions;
    const invN = n > 1 ? 1 / (n - 1) : 0;
    const cell = linkDist;
    const grid = new Map<number, number[]>();
    const keyOf = (cx: number, cy: number) => (cx * 73856093) ^ (cy * 19349663);

    for (let i = 0; i < n; i++) {
      const key = keyOf(
        Math.floor(pos[i * 3]! / cell),
        Math.floor(pos[i * 3 + 1]! / cell),
      );
      const bucket = grid.get(key);
      if (bucket) bucket.push(i);
      else grid.set(key, [i]);
    }

    const d2max = linkDist * linkDist;
    const pointerRadius = this.ext.h * 0.55;
    const perNode = new Uint8Array(n);
    let links = 0;

    outer: for (let i = 0; i < n; i++) {
      if (perNode[i]! >= MAX_LINKS_PER_NODE) continue;
      const x = pos[i * 3]!;
      const y = pos[i * 3 + 1]!;
      const z = pos[i * 3 + 2]!;
      const cx = Math.floor(x / cell);
      const cy = Math.floor(y / cell);

      for (let oc = 0; oc < NEIGHBOR_X.length; oc++) {
        const bucket = grid.get(keyOf(cx + NEIGHBOR_X[oc]!, cy + NEIGHBOR_Y[oc]!));
        if (!bucket) continue;
        for (const j of bucket) {
          if (oc === 0 && j <= i) continue; // own cell: forward pairs only
          if (perNode[j]! >= MAX_LINKS_PER_NODE) continue;
          const dx = pos[j * 3]! - x;
          const dy = pos[j * 3 + 1]! - y;
          const d2 = dx * dx + dy * dy;
          if (d2 > d2max) continue;

          let a = 1 - Math.sqrt(d2) / linkDist;
          if (pointer.active) {
            const pd = Math.hypot(
              (x + pos[j * 3]!) / 2 - pointer.x,
              (y + pos[j * 3 + 1]!) / 2 - pointer.y,
            );
            if (pd < pointerRadius) a *= 1 + (1 - pd / pointerRadius) * 1.6;
          }

          // Fracture: the link spanning the forged block severs; links fully
          // downstream carry the break amount so the shader tints them
          // danger. In the mechanism formation neighbors are chain-adjacent,
          // so the cut lands exactly at the forged block.
          const si = i * invN;
          const sj = j * invN;
          if (fracture > 1e-3 && si < fractureAt !== sj < fractureAt) {
            a *= 1 - 0.9 * fracture;
          }
          outBreaks[links * 2] = si >= fractureAt ? fracture : 0;
          outBreaks[links * 2 + 1] = sj >= fractureAt ? fracture : 0;

          const o = links * 6;
          outPositions[o] = x;
          outPositions[o + 1] = y;
          outPositions[o + 2] = z;
          outPositions[o + 3] = pos[j * 3]!;
          outPositions[o + 4] = pos[j * 3 + 1]!;
          outPositions[o + 5] = pos[j * 3 + 2]!;
          outAlphas[links * 2] = a;
          outAlphas[links * 2 + 1] = a;
          links++;
          perNode[i] = perNode[i]! + 1;
          perNode[j] = perNode[j]! + 1;
          if (links >= maxLinks) break outer;
          if (perNode[i]! >= MAX_LINKS_PER_NODE) continue outer;
        }
      }
    }

    return links;
  }
}
