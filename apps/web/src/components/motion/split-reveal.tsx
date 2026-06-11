'use client';

import * as React from 'react';
import gsap from 'gsap';
import { SplitText } from 'gsap/SplitText';

if (typeof window !== 'undefined') {
  gsap.registerPlugin(SplitText);
}

/**
 * Masked line reveal for display headlines. Fail-safe by construction: the
 * server renders the text fully visible (SEO, no-JS, reduced motion all see
 * plain type); only after fonts settle does SplitText wrap the laid-out
 * lines in masks and play the staggered rise. The split is reverted on
 * unmount so the DOM returns to clean text.
 */
export function SplitReveal({
  children,
  className,
  as = 'div',
  delay = 0,
}: {
  children: React.ReactNode;
  className?: string;
  as?: 'h1' | 'h2' | 'h3' | 'p' | 'div';
  delay?: number;
}) {
  const Tag = as;
  const elRef = React.useRef<HTMLElement | null>(null);
  const setRef = React.useCallback((node: Element | null) => {
    elRef.current = node as HTMLElement | null;
  }, []);

  React.useLayoutEffect(() => {
    const el = elRef.current;
    if (!el) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    let split: SplitText | null = null;
    let tween: gsap.core.Tween | null = null;
    let cancelled = false;

    // Split only once the webfonts have settled, so line boxes (and
    // therefore the masks) are measured against the real metrics.
    document.fonts.ready.then(() => {
      if (cancelled || !elRef.current) return;
      split = SplitText.create(el, { type: 'lines', mask: 'lines' });
      tween = gsap.from(split.lines, {
        yPercent: 112,
        duration: 1.05,
        ease: 'expo.out',
        stagger: 0.085,
        delay,
      });
    });

    return () => {
      cancelled = true;
      tween?.kill();
      split?.revert();
    };
  }, [delay]);

  return (
    <Tag ref={setRef} className={className}>
      {children}
    </Tag>
  );
}
