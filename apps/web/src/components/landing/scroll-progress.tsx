'use client';

import {
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'framer-motion';

/**
 * A quiet signature: a single small dot riding the far-left edge of the page,
 * its vertical position tracking overall scroll progress. mix-blend-difference
 * keeps it visible against both the black immersive frames and the white
 * editorial bands (it renders as the inverse of whatever sits behind it).
 * Spring-smoothed so it trails the scroll. Hidden under reduced motion and on
 * narrow viewports.
 */
export function ScrollProgress() {
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll();
  const smooth = useSpring(scrollYProgress, {
    stiffness: 120,
    damping: 30,
    mass: 0.4,
  });
  const top = useTransform(smooth, [0, 1], ['7%', '93%']);

  if (reduce) return null;

  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-y-0 left-0 z-40 hidden w-4 md:block"
    >
      <motion.span
        style={{ top }}
        className="absolute left-2 h-2.5 w-2.5 -translate-x-1/2 rounded-full bg-white mix-blend-difference"
      />
    </div>
  );
}
