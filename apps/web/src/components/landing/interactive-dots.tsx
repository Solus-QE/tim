'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';

/**
 * Interactive dot-grid decor: the static CSS `.dot-grid` stays as the base
 * layer (SSR-painted, identical to the non-interactive version) and a canvas
 * on top lights dots up around the pointer, easing in and out so the glow
 * trails the cursor. A few dots also pulse gently while idle.
 *
 * Fully inert under prefers-reduced-motion or coarse pointers (the base grid
 * stands alone), pauses off-screen and in hidden tabs, and reads its colors
 * from the CSS tokens so it works in the light hero and dark panels alike.
 */
export function InteractiveDots({
  className,
  density = 24,
  radius = 140,
}: {
  className?: string;
  /** Grid spacing in CSS pixels (matches `.dot-grid`'s background-size). */
  density?: number;
  /** Pointer falloff radius in CSS pixels. */
  radius?: number;
}) {
  const wrapperRef = React.useRef<HTMLDivElement>(null);
  const canvasRef = React.useRef<HTMLCanvasElement>(null);

  React.useEffect(() => {
    const wrapper = wrapperRef.current;
    const canvas = canvasRef.current;
    if (!wrapper || !canvas) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const coarse = window.matchMedia('(pointer: coarse)');

    let cleanup: (() => void) | null = null;

    const maybeStart = () => {
      cleanup?.();
      cleanup = null;
      if (reduced.matches || coarse.matches) return;
      cleanup = start(wrapper, canvas, density, radius);
    };

    maybeStart();
    reduced.addEventListener('change', maybeStart);
    coarse.addEventListener('change', maybeStart);
    return () => {
      reduced.removeEventListener('change', maybeStart);
      coarse.removeEventListener('change', maybeStart);
      cleanup?.();
    };
  }, [density, radius]);

  return (
    <div
      ref={wrapperRef}
      aria-hidden
      className={cn('pointer-events-none absolute inset-0', className)}
    >
      <div className="dot-grid absolute inset-0" />
      {/* h-full w-full is load-bearing: an absolutely positioned canvas is a
          replaced element, so inset-0 alone does NOT stretch it; it would
          keep its buffer attributes as CSS size and misalign the glow. */}
      <canvas ref={canvasRef} className="dot-grid-mask absolute inset-0 h-full w-full" />
    </div>
  );
}

type Rgb = [number, number, number];

function start(
  wrapper: HTMLDivElement,
  canvas: HTMLCanvasElement,
  density: number,
  radius: number,
): () => void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};

  let width = 0;
  let height = 0;
  let cols = 0;
  let rows = 0;
  let originX = 0;
  let originY = 0;
  let intensities = new Float32Array(0);
  // Idle shimmer: a sparse set of dots breathing on staggered sine phases.
  let pulseIndex: number[] = [];
  let pulsePhase: number[] = [];

  let base: Rgb = [200, 200, 200];
  let baseAlpha = 1;
  let accent: Rgb = [255, 94, 31];

  let pointerX = -1e6;
  let pointerY = -1e6;
  let pointerIn = false;

  let raf = 0;
  let running = false;
  let inView = true;
  let last = performance.now();

  const readTokens = () => {
    const styles = getComputedStyle(canvas);
    const parsed = parseColor(ctx, styles.getPropertyValue('--dot').trim());
    if (parsed) {
      base = [parsed[0], parsed[1], parsed[2]];
      baseAlpha = parsed[3];
    }
    const brand = styles
      .getPropertyValue('--brand')
      .trim()
      .split(/\s+/)
      .map(Number);
    if (brand.length === 3 && brand.every(Number.isFinite)) {
      accent = brand as Rgb;
    }
  };

  const layout = () => {
    const rect = wrapper.getBoundingClientRect();
    width = Math.max(1, Math.round(rect.width));
    height = Math.max(1, Math.round(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // Mirror the CSS grid's background-position: center alignment.
    cols = Math.ceil(width / density) + 2;
    rows = Math.ceil(height / density) + 2;
    originX = width / 2 - Math.ceil(cols / 2) * density;
    originY = height / 2 - Math.ceil(rows / 2) * density;
    intensities = new Float32Array(cols * rows);
    const pulseCount = Math.min(24, Math.floor((cols * rows) / 60));
    pulseIndex = [];
    pulsePhase = [];
    for (let i = 0; i < pulseCount; i++) {
      // Deterministic-ish scatter; exact placement is decorative.
      pulseIndex.push(Math.floor(((i * 2654435761) >>> 8) % (cols * rows)));
      pulsePhase.push((i * Math.PI * 2) / pulseCount);
    }
  };

  const frame = (now: number) => {
    raf = 0;
    const dt = Math.min(48, now - last);
    last = now;
    ctx.clearRect(0, 0, width, height);

    const t = now / 1000;
    let active = false;

    for (let row = 0; row < rows; row++) {
      const y = originY + row * density;
      for (let col = 0; col < cols; col++) {
        const i = row * cols + col;
        const x = originX + col * density;

        let target = 0;
        if (pointerIn) {
          const dx = x - pointerX;
          const dy = y - pointerY;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < radius) {
            const k = 1 - dist / radius;
            target = k * k * (3 - 2 * k); // smoothstep falloff
          }
        }

        let v = intensities[i]!;
        v += (target - v) * Math.min(1, 0.0075 * dt);
        if (v < 0.004) v = 0;
        intensities[i] = v;

        // Idle shimmer on the sparse pulse set, layered under the pointer glow.
        let shown = v;
        const p = pulseIndex.indexOf(i);
        if (p !== -1) {
          const pulse = 0.18 + 0.17 * Math.sin(t * 0.9 + pulsePhase[p]!);
          if (pulse > shown) shown = pulse;
          active = true;
        }

        if (shown > 0.01) {
          active = active || v > 0;
          const r = base[0] + (accent[0] - base[0]) * shown;
          const g = base[1] + (accent[1] - base[1]) * shown;
          const b = base[2] + (accent[2] - base[2]) * shown;
          const alpha = Math.min(1, baseAlpha + (1 - baseAlpha) * shown) * shown;
          ctx.fillStyle = `rgba(${r | 0},${g | 0},${b | 0},${alpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(x, y, 1 + 0.9 * shown, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    if (running && inView && !document.hidden && (active || pointerIn)) {
      raf = requestAnimationFrame(frame);
    }
  };

  const wake = () => {
    if (!running || raf || !inView || document.hidden) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  };

  // Pointer tracking lives on the hosting section so the inert canvas never
  // intercepts clicks.
  const host: HTMLElement = wrapper.closest('section') ?? wrapper.parentElement ?? wrapper;
  const onMove = (e: PointerEvent) => {
    const rect = wrapper.getBoundingClientRect();
    pointerX = e.clientX - rect.left;
    pointerY = e.clientY - rect.top;
    pointerIn = true;
    wake();
  };
  const onLeave = () => {
    pointerIn = false;
    wake();
  };

  const resize = new ResizeObserver(() => {
    layout();
    wake();
  });
  const intersect = new IntersectionObserver((entries) => {
    inView = entries.some((e) => e.isIntersecting);
    if (inView) wake();
  });
  const themeWatch = new MutationObserver(() => {
    readTokens();
    wake();
  });
  const onVisibility = () => wake();

  readTokens();
  layout();
  running = true;
  resize.observe(wrapper);
  intersect.observe(wrapper);
  themeWatch.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['class'],
  });
  host.addEventListener('pointermove', onMove);
  host.addEventListener('pointerleave', onLeave);
  document.addEventListener('visibilitychange', onVisibility);
  wake();

  return () => {
    running = false;
    if (raf) cancelAnimationFrame(raf);
    resize.disconnect();
    intersect.disconnect();
    themeWatch.disconnect();
    host.removeEventListener('pointermove', onMove);
    host.removeEventListener('pointerleave', onLeave);
    document.removeEventListener('visibilitychange', onVisibility);
    ctx.clearRect(0, 0, width, height);
  };
}

/** Canonicalize any CSS color (hex, rgb, rgba) through the canvas parser. */
function parseColor(
  ctx: CanvasRenderingContext2D,
  value: string,
): [number, number, number, number] | null {
  if (!value) return null;
  ctx.fillStyle = '#000';
  ctx.fillStyle = value;
  const out = ctx.fillStyle;
  if (out.startsWith('#')) {
    const n = parseInt(out.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1];
  }
  const m = out.match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)/);
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined ? 1 : Number(m[4])];
}
