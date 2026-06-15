'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';

/**
 * Per-word scroll reveal — the redesign's signature motion (the Tresmares move:
 * a single large statement whose words rise and fade in sequence as the line
 * enters). Fail-safe by construction, like {@link Reveal}: the words render
 * VISIBLE on the server and stay visible unless JavaScript runs, motion is
 * allowed, and the line is provably below the viewport at mount. Only then is
 * `is-armed` added (hiding the words) and an IntersectionObserver waits to add
 * `is-in`, which plays the index-staggered rise (see `.word-reveal` in
 * globals.css). `text` may contain "\n" to force line breaks; the word index
 * (and therefore the stagger) runs continuously across lines.
 */
export function WordReveal({
  text,
  className,
  as = 'p',
}: {
  text: string;
  className?: string;
  as?: 'h1' | 'h2' | 'h3' | 'p' | 'div';
}) {
  const Tag = as;
  const ref = React.useRef<HTMLElement | null>(null);
  const setRef = React.useCallback((node: Element | null) => {
    ref.current = node as HTMLElement | null;
  }, []);

  React.useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // Only arm (and animate) lines that start fully below the fold; anything
    // already on screen at mount stays visible, exactly like Reveal.
    if (el.getBoundingClientRect().top < window.innerHeight) return;

    el.classList.add('is-armed');
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          el.classList.add('is-in');
          observer.disconnect();
        }
      },
      { threshold: 0.2 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const lines = text.split('\n');
  let wi = 0;
  return (
    <Tag ref={setRef} className={cn('word-reveal', className)}>
      {lines.map((line, li) => (
        <React.Fragment key={li}>
          {li > 0 && <br />}
          {line.split(/\s+/).filter(Boolean).map((word, k) => {
            const idx = wi++;
            return (
              <React.Fragment key={k}>
                <span className="word" style={{ '--wi': idx } as React.CSSProperties}>
                  {word}
                </span>{' '}
              </React.Fragment>
            );
          })}
        </React.Fragment>
      ))}
    </Tag>
  );
}
