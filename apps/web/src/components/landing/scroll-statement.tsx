'use client';

import { useRef } from 'react';
import {
  motion,
  useMotionTemplate,
  useReducedMotion,
  useScroll,
  useTransform,
  type MotionValue,
} from 'framer-motion';
import { Parallax } from './parallax';

function Word({
  children,
  range,
  progress,
}: {
  children: string;
  range: [number, number];
  progress: MotionValue<number>;
}) {
  const opacity = useTransform(progress, range, [0.08, 1]);
  const y = useTransform(progress, range, [14, 0]);
  const blurPx = useTransform(progress, range, [5, 0]);
  const filter = useMotionTemplate`blur(${blurPx}px)`;
  return (
    <motion.span style={{ opacity, y, filter }} className="mr-[0.25em] inline-block">
      {children}
    </motion.span>
  );
}

/**
 * The reference's calm center move: one large statement, set centered with room
 * around it, whose words resolve from a faint blur to crisp ink as the line is
 * scrolled through (scroll-scrubbed, not a one-shot), the whole line riding a
 * gentle parallax so it drifts against the black. Reduced motion renders it
 * solid and still.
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
    <section id={id} ref={ref} className="relative border-t border-white/10 bg-black">
      <Parallax distance={reduce ? 0 : 36} className="container-wide py-36 text-center md:py-56">
        {eyebrow && <p className="mono-eyebrow mb-12 text-neutral-500">{eyebrow}</p>}
        <p className="mono-display mx-auto max-w-5xl text-[clamp(2.4rem,6vw,5.25rem)] text-white">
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
      </Parallax>
    </section>
  );
}
