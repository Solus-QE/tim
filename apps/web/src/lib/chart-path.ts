/**
 * Monotone cubic (Fritsch–Carlson) spline through (xs, ys), returned as an SVG
 * path. The curve passes through every sample point and only bends *between*
 * them, never overshooting — so an equity line reads as smoothly as Apple's
 * Stocks app without inventing peaks or troughs the data never reached. Shared
 * by every hand-rolled chart so the curve feel is identical app-wide.
 */
export function monotonePath(xs: number[], ys: number[]): string {
  const n = xs.length;
  if (n === 0) return '';
  if (n === 1) return `M${xs[0]!.toFixed(2)} ${ys[0]!.toFixed(2)}`;
  if (n === 2) return `M${xs[0]!.toFixed(2)} ${ys[0]!.toFixed(2)} L${xs[1]!.toFixed(2)} ${ys[1]!.toFixed(2)}`;

  const dx: number[] = [];
  const slope: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx[i] = xs[i + 1]! - xs[i]!;
    slope[i] = (ys[i + 1]! - ys[i]!) / (dx[i]! || 1);
  }

  const m = new Array<number>(n);
  m[0] = slope[0]!;
  m[n - 1] = slope[n - 2]!;
  for (let i = 1; i < n - 1; i++) {
    if (slope[i - 1]! * slope[i]! <= 0) m[i] = 0;
    else m[i] = (slope[i - 1]! + slope[i]!) / 2;
  }
  // Clamp tangents to preserve monotonicity (no overshoot between samples).
  for (let i = 0; i < n - 1; i++) {
    if (slope[i] === 0) {
      m[i] = 0;
      m[i + 1] = 0;
      continue;
    }
    const a = m[i]! / slope[i]!;
    const b = m[i + 1]! / slope[i]!;
    const h = Math.hypot(a, b);
    if (h > 3) {
      const t = 3 / h;
      m[i] = t * a * slope[i]!;
      m[i + 1] = t * b * slope[i]!;
    }
  }

  let d = `M${xs[0]!.toFixed(2)} ${ys[0]!.toFixed(2)}`;
  for (let i = 0; i < n - 1; i++) {
    const c1x = xs[i]! + dx[i]! / 3;
    const c1y = ys[i]! + (m[i]! * dx[i]!) / 3;
    const c2x = xs[i + 1]! - dx[i]! / 3;
    const c2y = ys[i + 1]! - (m[i + 1]! * dx[i]!) / 3;
    d += ` C${c1x.toFixed(2)} ${c1y.toFixed(2)} ${c2x.toFixed(2)} ${c2y.toFixed(2)} ${xs[i + 1]!.toFixed(2)} ${ys[i + 1]!.toFixed(2)}`;
  }
  return d;
}
