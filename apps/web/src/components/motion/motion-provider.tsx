'use client';

import * as React from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';

// Client components still render on the server for initial HTML; only touch
// browser-bound plugin state in the browser.
if (typeof window !== 'undefined') {
  gsap.registerPlugin(ScrollTrigger);
}

/**
 * Marketing-only motion infrastructure: one Lenis smooth-scroll instance
 * driven by the GSAP ticker and kept in sync with ScrollTrigger (the capital
 * field's scroll director hangs its scene triggers off this). Renders
 * children untouched. Under prefers-reduced-motion it never starts, leaving
 * native scrolling exactly as it was; touch scrolling stays native either
 * way (Lenis does not hijack touch by default). Anchor links are handled by
 * Lenis while it owns the scroll (see the html.lenis override in
 * globals.css).
 */
export function MotionProvider({ children }: { children: React.ReactNode }) {
  React.useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    // A lower lerp gives the heavier, weighted glide of monopo's Locomotive
    // scroll (content trails the wheel a beat), which the parallax layers ride.
    const lenis = new Lenis({ lerp: 0.08, anchors: true });
    lenis.on('scroll', () => ScrollTrigger.update());
    // Expose the instance so components (e.g. the pillars section's jump nav)
    // can scroll through Lenis instead of fighting it with native scrollTo.
    (window as unknown as { __lenis?: Lenis }).__lenis = lenis;

    const onTick = (time: number) => lenis.raf(time * 1000);
    gsap.ticker.add(onTick);
    gsap.ticker.lagSmoothing(0);

    return () => {
      gsap.ticker.remove(onTick);
      lenis.destroy();
      delete (window as unknown as { __lenis?: Lenis }).__lenis;
    };
  }, []);

  return <>{children}</>;
}
