'use client';

import * as React from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SCENES, type SceneName, type Weights } from './field-states';

if (typeof window !== 'undefined') {
  gsap.registerPlugin(ScrollTrigger);
}

/**
 * The scroll director: one scrubbed GSAP tween per [data-scene] section,
 * each pulling the shared weight vector toward that scene's one-hot as the
 * section enters the viewport. Entrance bands (top 78% to top 32%) never
 * overlap because every landing section is far taller than the band, so the
 * crossfades chain cleanly in both scroll directions. Pages with no
 * [data-scene] markers (contact, legal) ease back to the ambient hero
 * formation.
 */
export function useScrollDirector(
  weights: { current: Weights },
  pathname: string,
): void {
  React.useEffect(() => {
    let tweens: gsap.core.Tween[] = [];

    // Wait one frame so the new route's sections exist and have layout.
    const raf = requestAnimationFrame(() => {
      const sections = Array.from(
        document.querySelectorAll<HTMLElement>('[data-scene]'),
      );

      if (sections.length === 0) {
        tweens = [
          gsap.to(weights.current, {
            hero: 1,
            mechanism: 0,
            product: 0,
            proof: 0,
            cta: 0,
            duration: 1.2,
            ease: 'power2.out',
            overwrite: 'auto',
          }),
        ];
        return;
      }

      tweens = sections.flatMap((el) => {
        const name = el.dataset.scene as SceneName;
        if (!SCENES.includes(name)) return [];
        const oneHot = Object.fromEntries(
          SCENES.map((s) => [s, s === name ? 1 : 0]),
        );
        return [
          gsap.to(weights.current, {
            ...oneHot,
            ease: 'none',
            immediateRender: false,
            scrollTrigger: {
              trigger: el,
              start: 'top 78%',
              end: 'top 32%',
              scrub: 0.5,
              invalidateOnRefresh: true,
            },
          }),
        ];
      });
      ScrollTrigger.refresh();
    });

    return () => {
      cancelAnimationFrame(raf);
      for (const tween of tweens) {
        tween.scrollTrigger?.kill();
        tween.kill();
      }
    };
  }, [weights, pathname]);
}
