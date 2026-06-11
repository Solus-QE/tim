'use client';

import * as React from 'react';
import gsap from 'gsap';
import { cn } from '@/lib/utils';

/**
 * Magnetic hover: the wrapped element leans toward the pointer while hovered
 * and springs home on leave. The home position is measured on pointer enter
 * (when the element is at rest), so the pull never feeds back on itself.
 * Fine pointers with motion allowed only; otherwise this is an inert
 * wrapper. Keep strength subtle: this is a lean, not a chase.
 */
export function Magnetic({
  children,
  className,
  strength = 0.3,
}: {
  children: React.ReactNode;
  className?: string;
  strength?: number;
}) {
  const ref = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;

    const xTo = gsap.quickTo(el, 'x', { duration: 0.45, ease: 'power3.out' });
    const yTo = gsap.quickTo(el, 'y', { duration: 0.45, ease: 'power3.out' });
    let homeX = 0;
    let homeY = 0;

    const onEnter = (e: PointerEvent) => {
      const rect = el.getBoundingClientRect();
      homeX = rect.left + rect.width / 2;
      homeY = rect.top + rect.height / 2;
      onMove(e);
    };
    const onMove = (e: PointerEvent) => {
      xTo((e.clientX - homeX) * strength);
      yTo((e.clientY - homeY) * strength);
    };
    const onLeave = () => {
      xTo(0);
      yTo(0);
    };

    el.addEventListener('pointerenter', onEnter);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerleave', onLeave);
    return () => {
      el.removeEventListener('pointerenter', onEnter);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerleave', onLeave);
      gsap.killTweensOf(el);
      gsap.set(el, { x: 0, y: 0 });
    };
  }, [strength]);

  return (
    <div ref={ref} className={cn('inline-block will-change-transform', className)}>
      {children}
    </div>
  );
}
