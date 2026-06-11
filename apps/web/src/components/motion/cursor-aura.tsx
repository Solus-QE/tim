'use client';

import * as React from 'react';
import gsap from 'gsap';

/**
 * Ember cursor aura: a soft radial glow that trails the pointer and swells
 * over interactive targets (links, buttons, [data-cursor]). The system
 * cursor is never hidden or replaced; this is presence, not a pointer.
 * Fine pointers with motion allowed only. Screen blending makes it pure
 * light emission on obsidian and lets it vanish naturally on the light
 * theme.
 */
export function CursorAura() {
  const ref = React.useRef<HTMLDivElement>(null);
  const [enabled, setEnabled] = React.useState(false);

  React.useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    setEnabled(true);
  }, []);

  React.useEffect(() => {
    if (!enabled) return;
    const el = ref.current;
    if (!el) return;

    // gsap owns the transform, so centering rides along as percent offsets.
    gsap.set(el, { xPercent: -50, yPercent: -50 });
    const xTo = gsap.quickTo(el, 'x', { duration: 0.55, ease: 'power3.out' });
    const yTo = gsap.quickTo(el, 'y', { duration: 0.55, ease: 'power3.out' });
    const scaleTo = gsap.quickTo(el, 'scale', { duration: 0.4, ease: 'power3.out' });
    const fadeTo = gsap.quickTo(el, 'opacity', { duration: 0.4, ease: 'power2.out' });

    const onMove = (e: PointerEvent) => {
      const hot = isInteractive(e.target);
      xTo(e.clientX);
      yTo(e.clientY);
      scaleTo(hot ? 1.8 : 1);
      fadeTo(hot ? 0.5 : 0.28);
    };
    const onLeave = () => fadeTo(0);

    window.addEventListener('pointermove', onMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', onLeave);
    window.addEventListener('blur', onLeave);
    return () => {
      window.removeEventListener('pointermove', onMove);
      document.documentElement.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('blur', onLeave);
      gsap.killTweensOf(el);
    };
  }, [enabled]);

  if (!enabled) return null;
  return (
    <div
      ref={ref}
      aria-hidden
      className="pointer-events-none fixed left-0 top-0 z-[80] h-24 w-24 rounded-full opacity-0 mix-blend-screen"
      style={{
        background:
          'radial-gradient(closest-side, rgb(var(--brand) / 0.55), rgb(var(--brand) / 0.12) 55%, transparent 100%)',
      }}
    />
  );
}

function isInteractive(target: EventTarget | null): boolean {
  return (
    target instanceof Element &&
    Boolean(target.closest('a, button, [data-cursor]'))
  );
}
