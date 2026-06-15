'use client';

import { useRef } from 'react';
import Link from 'next/link';
import { motion, useReducedMotion, useScroll, useTransform } from 'framer-motion';

const WORDS = ['Proof', 'over', 'promises'];
const EASE = [0.16, 1, 0.3, 1] as const;

/**
 * Full-bleed photographic hero in the Tresmares register. The grayscale summit
 * sits in a right-weighted panel so the huge ink word-stack reads on clean
 * white at the left (never fighting the dark peak). The words rise into place on
 * load; on scroll the photo drifts and scales while the headline lifts and
 * fades. A quiet tagline sits lower-right, a scroll cue lower-left, and a single
 * red mark rides the far-left edge. Reduced motion holds everything still.
 */
export function HeroPhoto() {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start start', 'end start'],
  });

  const imgY = useTransform(scrollYProgress, [0, 1], ['0%', '14%']);
  const imgScale = useTransform(scrollYProgress, [0, 1], [1.04, 1.14]);
  const headingY = useTransform(scrollYProgress, [0, 1], ['0%', '-24%']);
  const fade = useTransform(scrollYProgress, [0, 0.72], [1, 0]);

  return (
    <section
      ref={ref}
      className="relative h-[100svh] min-h-[640px] w-full overflow-hidden bg-canvas"
    >
      {/* Grayscale summit, weighted to the right so the left stays clean white */}
      <motion.div
        style={reduce ? undefined : { y: imgY, scale: imgScale }}
        className="absolute inset-y-0 right-0 w-[72%] origin-top sm:w-[64%] md:w-[58%]"
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- full-bleed CSS-filtered parallax background, not a content image */}
        <img
          src="/landing/hero-mountain.png"
          alt="A summit rising above a sea of cloud"
          fetchPriority="high"
          decoding="async"
          className="h-full w-full object-cover object-center [filter:grayscale(1)_contrast(1.05)]"
        />
        {/* wash the left edge into the white canvas so the headline stays crisp */}
        <div className="absolute inset-0 bg-gradient-to-r from-canvas via-canvas/45 to-transparent" />
        <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-canvas/80 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-b from-transparent to-canvas" />
      </motion.div>

      {/* Single red mark on the far-left edge — the reference's quiet accent */}
      <span
        aria-hidden
        className="absolute left-0 top-1/2 z-10 h-12 w-[3px] -translate-y-1/2 bg-accent"
      />

      {/* Headline */}
      <motion.div
        style={reduce ? undefined : { y: headingY, opacity: fade }}
        className="container-hero relative flex h-full flex-col justify-center pt-[72px]"
      >
        <h1 className="display max-w-[15ch] text-[clamp(3.5rem,12.5vw,11.5rem)] leading-[0.72] tracking-[-0.045em] text-ink">
          {WORDS.map((w, i) => (
            <span key={w} className="block overflow-hidden pb-[0.06em]">
              <motion.span
                initial={reduce ? false : { y: '115%' }}
                animate={{ y: 0 }}
                transition={{ duration: 1.05, delay: 0.12 + i * 0.1, ease: EASE }}
                className="reveal-ssr-mask block"
              >
                {w}
              </motion.span>
            </span>
          ))}
        </h1>
      </motion.div>

      {/* Tagline, lower-right */}
      <motion.div
        initial={reduce ? false : { opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.9, delay: 0.66, ease: EASE }}
        className="reveal-ssr container-hero pointer-events-none absolute inset-x-0 bottom-24 md:bottom-28"
      >
        <div className="pointer-events-auto ml-auto max-w-[20rem] md:max-w-[22rem]">
          <p className="text-pretty text-[17px] leading-snug text-ink md:text-[19px]">
            A marketplace pairing algorithmic traders with the accredited
            investors who back them, on track records anyone can verify.
          </p>
          <Link
            href="/how-it-works"
            className="group mt-4 inline-flex items-center gap-2 border-b border-ink pb-1 text-sm font-medium text-ink transition-colors hover:border-accent-muted hover:text-accent-muted"
          >
            How verification works
            <span className="inline-block transition-transform duration-300 group-hover:translate-x-1">
              {'→'}
            </span>
          </Link>
        </div>
      </motion.div>

      {/* Scroll cue, lower-left */}
      <motion.div
        style={reduce ? undefined : { opacity: fade }}
        className="container-hero pointer-events-none absolute inset-x-0 bottom-8 flex items-center gap-3 text-[11px] uppercase tracking-[0.28em] text-ink-muted"
      >
        <span className="relative inline-block h-9 w-px overflow-hidden bg-ink/20">
          {!reduce && (
            <motion.span
              animate={{ y: ['-100%', '100%'] }}
              transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
              className="absolute inset-0 block bg-ink"
            />
          )}
        </span>
        Scroll
      </motion.div>
    </section>
  );
}
