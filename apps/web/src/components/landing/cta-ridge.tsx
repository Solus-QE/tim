'use client';

import { useRef } from 'react';
import { motion, useReducedMotion, useInView } from 'framer-motion';

/**
 * Closing act in the reference's register: a grayscale ridge bleeds full-width
 * behind a large headline, with the page's canvas washing in from the left so
 * the ink headline and the conversion card stay legible. The waitlist form is
 * passed in as children so this stays presentational.
 */
export function CtaRidge({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const inView = useInView(ref, { once: true, margin: '-18%' });

  return (
    <section className="relative overflow-hidden border-t border-line">
      {/* eslint-disable-next-line @next/next/no-img-element -- full-bleed CSS-filtered background, not a content image */}
      <img
        src="/landing/cta-ridge.png"
        alt="A long ridge line under an overcast sky"
        loading="lazy"
        decoding="async"
        className="absolute inset-0 h-full w-full object-cover [filter:grayscale(1)_contrast(1.02)]"
      />
      <div className="absolute inset-0 bg-gradient-to-r from-canvas via-canvas/85 to-canvas/30" />
      <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-canvas to-transparent" />
      <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-canvas to-transparent" />

      <div
        ref={ref}
        className="container-wide relative grid items-center gap-x-16 gap-y-12 py-28 md:grid-cols-12 md:py-40"
      >
        <motion.div
          initial={reduce ? false : { opacity: 0, y: 30 }}
          animate={inView ? { opacity: 1, y: 0 } : undefined}
          transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
          className="reveal-ssr md:col-span-7"
        >
          <p className="kicker-accent">Next</p>
          <h2 className="display mt-5 max-w-2xl text-balance text-[clamp(2.6rem,7vw,5rem)] leading-[0.95] tracking-[-0.035em] text-ink">
            A track record
            <br />
            you can re-run.
          </h2>
          <p className="lede mt-7 max-w-md text-pretty text-base text-ink-muted">
            Pre-revenue and pre-license. The verification engine and the first
            verified profiles work today. Real traders, an RIA partnership, and
            live trading are next. Join the waitlist to follow along.
          </p>
        </motion.div>

        <motion.div
          initial={reduce ? false : { opacity: 0, y: 24 }}
          animate={inView ? { opacity: 1, y: 0 } : undefined}
          transition={{ duration: 0.8, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
          className="reveal-ssr md:col-span-5"
        >
          <div className="rounded-md border border-line bg-canvas-card/90 p-6 shadow-soft backdrop-blur-sm md:p-7">
            {children}
          </div>
        </motion.div>
      </div>
    </section>
  );
}
