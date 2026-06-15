'use client';

import { useRef } from 'react';
import {
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
  type MotionValue,
} from 'framer-motion';

function Word({
  children,
  range,
  progress,
}: {
  children: string;
  range: [number, number];
  progress: MotionValue<number>;
}) {
  const opacity = useTransform(progress, range, [0.16, 1]);
  const y = useTransform(progress, range, [8, 0]);
  return (
    <motion.span style={{ opacity, y }} className="mr-[0.25em] inline-block">
      {children}
    </motion.span>
  );
}

/**
 * The reference's calm center move: one large statement, set centered with room
 * around it, whose words resolve from faint to ink as the line is scrolled
 * through (scroll-scrubbed, not a one-shot). Reduced motion renders it solid.
 */
export function ScrollStatement({
  eyebrow,
  text,
  id,
}: {
  eyebrow?: string;
  text: string;
  id?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start 0.85', 'start 0.32'],
  });

  const words = text.split(' ');

  return (
    <section id={id} ref={ref} className="relative border-t border-line">
      <div className="container-wide py-28 text-center md:py-44">
        {eyebrow && (
          <p className="mb-10 text-[12px] font-semibold uppercase tracking-[0.28em] text-accent-muted">
            {eyebrow}
          </p>
        )}
        <p className="display mx-auto max-w-5xl text-balance text-[clamp(1.95rem,4.6vw,3.7rem)] leading-[0.98] tracking-[-0.04em] text-ink">
          {reduce
            ? text
            : words.map((w, i) => {
                const start = i / words.length;
                const end = start + 1 / words.length;
                return (
                  <Word key={i} range={[start, end]} progress={scrollYProgress}>
                    {w}
                  </Word>
                );
              })}
        </p>
      </div>
    </section>
  );
}
