'use client';

import { useRef, type ReactNode } from 'react';
import {
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'framer-motion';

/**
 * Scroll parallax (monopo register). Wraps content and drifts it vertically as
 * it passes through the viewport, so stacked layers travel at different speeds
 * and the page reads with real depth — the Locomotive `data-scroll-speed` feel
 * that monopo.vn runs on nearly every element. A positive `distance` makes the
 * layer LEAD (rise faster than the scroll); negative makes it LAG (a background
 * that trails). Spring-smoothed over the Lenis scroll. Holds perfectly still
 * under prefers-reduced-motion.
 */
export function Parallax({
  children,
  distance = 80,
  className,
}: {
  children: ReactNode;
  distance?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start end', 'end start'],
  });
  const raw = useTransform(scrollYProgress, [0, 1], [distance, -distance]);
  const y = useSpring(raw, { stiffness: 90, damping: 24, mass: 0.5 });
  // `relative` so framer-motion's useScroll resolves this target's offset
  // correctly (a static-position target warns and mis-measures).
  return (
    <motion.div
      ref={ref}
      style={reduce ? undefined : { y }}
      className={['relative', className].filter(Boolean).join(' ')}
    >
      {children}
    </motion.div>
  );
}

/**
 * Horizontal scroll drift. A line slides sideways as its section scrolls through
 * the viewport — monopo slides big display text horizontally as you move down
 * the page. `from`/`to` are translateX values (any CSS unit) mapped across the
 * section's progress. Driven straight off the (already smoothed) Lenis scroll;
 * no spring, since spring physics on a unit string is unreliable. Static under
 * prefers-reduced-motion.
 */
export function ScrollSlideX({
  children,
  from = '6%',
  to = '-6%',
  className,
}: {
  children: ReactNode;
  from?: string;
  to?: string;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start end', 'end start'],
  });
  const x = useTransform(scrollYProgress, [0, 1], [from, to]);
  return (
    <div ref={ref} className={['relative', className].filter(Boolean).join(' ')}>
      <motion.div style={reduce ? undefined : { x }} className="will-change-transform">
        {children}
      </motion.div>
    </div>
  );
}
