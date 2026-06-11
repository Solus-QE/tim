'use client';

import * as React from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

if (typeof window !== 'undefined') {
  gsap.registerPlugin(ScrollTrigger);
}

/**
 * Scroll parallax: translates its children from +shift to -shift pixels as
 * the element crosses the viewport, scrubbed against scroll. Decorative
 * depth only; inert under reduced motion (content simply sits in flow).
 * Keep this wrapper OUTSIDE any CSS-animated transform (.float-slow, .rise)
 * so the transforms live on separate elements and compose.
 */
export function Parallax({
  children,
  className,
  shift = 36,
}: {
  children: React.ReactNode;
  className?: string;
  shift?: number;
}) {
  const ref = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const tween = gsap.fromTo(
      el,
      { y: shift },
      {
        y: -shift,
        ease: 'none',
        scrollTrigger: {
          trigger: el,
          start: 'top bottom',
          end: 'bottom top',
          scrub: 0.6,
          invalidateOnRefresh: true,
        },
      },
    );
    return () => {
      tween.scrollTrigger?.kill();
      tween.kill();
      gsap.set(el, { y: 0 });
    };
  }, [shift]);

  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
