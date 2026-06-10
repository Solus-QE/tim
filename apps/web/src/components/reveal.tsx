'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';

/**
 * Scroll-triggered section reveal. Fail-safe by construction: content renders
 * VISIBLE on the server and stays visible unless JavaScript runs, motion is
 * allowed, and the element is provably below the viewport at mount. Only then
 * does it hide and wait for the IntersectionObserver to play the rise.
 */
export function Reveal({
  children,
  className,
  delay = 100,
}: {
  children: React.ReactNode;
  className?: string;
  /** ms before the rise starts once the section enters the viewport. */
  delay?: number;
}) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [phase, setPhase] = React.useState<'visible' | 'hidden' | 'revealed'>(
    'visible',
  );

  React.useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const rect = el.getBoundingClientRect();
    if (rect.top >= window.innerHeight) {
      setPhase('hidden');
      const observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) {
            setPhase('revealed');
            observer.disconnect();
          }
        },
        { threshold: 0.15 },
      );
      observer.observe(el);
      return () => observer.disconnect();
    }
  }, []);

  return (
    <div
      ref={ref}
      className={cn(
        phase === 'hidden' && 'opacity-0',
        phase === 'revealed' && 'fade-in-up',
        className,
      )}
      style={phase === 'revealed' ? { animationDelay: `${delay}ms` } : undefined}
    >
      {children}
    </div>
  );
}
