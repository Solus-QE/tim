'use client';

import { useEffect, useRef } from 'react';
import Link from 'next/link';
import {
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'framer-motion';
import { MercuryField } from './mercury-field';

const WORDS = ['Proof', 'over', 'promises'];
const EASE = [0.16, 1, 0.3, 1] as const;
// The hero statement rises in as the preloader curtain lifts away (see
// `.preloader*` in globals.css; the black curtain lifts ~0.85s and clears
// ~1.5s), so the type surfaces with the reveal rather than sitting under it.
// Kept short so the LCP element paints well under the 2.5s target.
const INTRO = 0.85;

/**
 * Cinematic hero (monopo register). The composition IS the type: one monumental
 * whisper-weight statement fills the black frame over a flowing liquid mercury
 * render — nothing competes with it. The one-line descriptor and the quiet
 * conversion + learn links sit as a film-title caption pinned to the bottom edge,
 * not stacked under the headline. A rotating "SCROLL DOWN" badge anchors the
 * lower-left. On scroll the orb drifts and scales while the headline lifts and
 * fades. Reduced motion holds everything still.
 */
export function HeroPhoto() {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start start', 'end start'],
  });

  const fieldY = useTransform(scrollYProgress, [0, 1], ['0%', '14%']);
  const fieldScale = useTransform(scrollYProgress, [0, 1], [1, 1.14]);
  const headingY = useTransform(scrollYProgress, [0, 1], ['0%', '-30%']);
  const fade = useTransform(scrollYProgress, [0, 0.72], [1, 0]);

  // Pointer parallax: the headline drifts a few pixels with the cursor while the
  // shader field shifts the opposite way, separating them into two planes for a
  // shallow 3D depth. Spring-smoothed; never runs under reduced motion.
  const pointerX = useSpring(0, { stiffness: 45, damping: 18, mass: 0.6 });
  const pointerY = useSpring(0, { stiffness: 45, damping: 18, mass: 0.6 });
  useEffect(() => {
    if (reduce) return;
    const onMove = (e: PointerEvent) => {
      pointerX.set((e.clientX / window.innerWidth - 0.5) * 6);
      pointerY.set((e.clientY / window.innerHeight - 0.5) * 4);
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, [reduce, pointerX, pointerY]);

  return (
    <section
      ref={ref}
      className="relative h-[100svh] min-h-[640px] w-full overflow-hidden bg-black text-white"
    >
      {/* Liquid mercury orb */}
      <motion.div
        style={reduce ? undefined : { y: fieldY, scale: fieldScale }}
        className="absolute inset-0 origin-center"
      >
        <MercuryField />
      </motion.div>

      {/* Soft dark pool behind the type, for legibility over the bright lobes */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_62%_46%_at_50%_44%,rgba(0,0,0,0.42),transparent_72%)]" />

      {/* The composition: a single monumental statement, centered, type-only */}
      <motion.div
        style={reduce ? undefined : { y: headingY, opacity: fade }}
        className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center"
      >
        <motion.h1
          style={reduce ? undefined : { x: pointerX, y: pointerY }}
          className="mono-hero text-[clamp(1.65rem,4vw,3.1rem)] font-normal tracking-[0.01em] text-white/85"
        >
          {/* One calm fade-up, the way monopo's hero line simply surfaces, rather
              than a staggered per-word clip rise. */}
          <motion.span
            initial={reduce ? false : { opacity: 0, y: '0.5em' }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 1.15, delay: INTRO, ease: EASE }}
            className="reveal-ssr inline-block"
          >
            {WORDS.join(' ')}
          </motion.span>
        </motion.h1>
      </motion.div>

      {/* Film-title caption: descriptor + quiet links, pinned bottom edge */}
      <motion.div
        style={reduce ? undefined : { opacity: fade }}
        className="reveal-ssr container-hero absolute inset-x-0 bottom-9 z-10"
      >
        <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-end">
          <div className="flex max-w-md flex-col items-start gap-4 md:items-end md:text-right">
            <p className="mono-body text-[15px] text-white/75">
              A marketplace pairing algorithmic traders with the accredited
              investors who back them, on track records anyone can verify.
            </p>
            <div className="flex items-center gap-6">
              <Link
                href="#waitlist"
                className="group inline-flex items-center gap-2 rounded-full bg-white px-5 py-2 text-[12px] font-medium uppercase tracking-[0.18em] text-black transition-colors hover:bg-white/85"
              >
                Join the waitlist
              </Link>
              <Link
                href="/how-it-works"
                className="group inline-flex items-center gap-2 border-b border-white/30 pb-1 text-[12px] font-medium uppercase tracking-[0.18em] text-white/80 transition-colors hover:border-white hover:text-white"
              >
                How it works
                <span aria-hidden className="inline-block transition-transform duration-300 group-hover:translate-x-1">
                  {'→'}
                </span>
              </Link>
            </div>
          </div>
        </div>
      </motion.div>

      {/* Rotating circular scroll badge, lower-left */}
      <motion.div
        style={reduce ? undefined : { opacity: fade }}
        className="pointer-events-none absolute bottom-9 left-8 h-24 w-24 md:left-12"
      >
        <svg
          viewBox="0 0 100 100"
          className="h-full w-full animate-[spin_16s_linear_infinite] text-white/70 motion-reduce:animate-none"
          aria-hidden
        >
          <defs>
            <path id="scrollArc" d="M50,50 m-36,0 a36,36 0 1,1 72,0 a36,36 0 1,1 -72,0" />
          </defs>
          <text fill="currentColor" style={{ fontSize: '9px', letterSpacing: '0.22em' }}>
            <textPath href="#scrollArc">SCROLL DOWN · SCROLL DOWN · </textPath>
          </text>
        </svg>
        <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-white/70" aria-hidden>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 5v14M6 13l6 6 6-6" />
          </svg>
        </span>
      </motion.div>
    </section>
  );
}
