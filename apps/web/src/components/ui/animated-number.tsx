'use client';

import * as React from 'react';

const fmt = (n: number) => Math.round(n).toLocaleString('en-US');

/**
 * Counts a stat up from zero the first time it scrolls into view. Honest by
 * construction: the server renders the real final value and the count-up only
 * redraws that same number, so no-JS, reduced-motion, and crawlers all see
 * the true figure. Formatting is pinned to en-US on both sides so hydration
 * agrees with the server. Render inside a `.nums` parent so the tabular
 * digits keep the layout from jittering mid-count.
 */
export function AnimatedNumber({
  value,
  duration = 1200,
}: {
  value: number;
  /** ms for the full count, eased out so the last digits settle slowly. */
  duration?: number;
}) {
  const ref = React.useRef<HTMLSpanElement>(null);

  React.useEffect(() => {
    const el = ref.current;
    if (!el || value <= 0) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    let raf = 0;
    let played = false;
    const observer = new IntersectionObserver(
      (entries) => {
        if (played || !entries.some((e) => e.isIntersecting)) return;
        played = true;
        observer.disconnect();
        const t0 = performance.now();
        const tick = (now: number) => {
          const p = Math.min(1, (now - t0) / duration);
          const eased = 1 - Math.pow(1 - p, 3);
          el.textContent = fmt(value * eased);
          if (p < 1) raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      },
      { threshold: 0.5 },
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
      if (raf) cancelAnimationFrame(raf);
      el.textContent = fmt(value);
    };
  }, [value, duration]);

  return <span ref={ref}>{fmt(value)}</span>;
}
