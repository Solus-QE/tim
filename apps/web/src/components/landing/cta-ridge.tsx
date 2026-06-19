'use client';

import { useRef } from 'react';
import { motion, useReducedMotion, useInView } from 'framer-motion';
import { MercuryField } from './mercury-field';

const EASE = [0.16, 1, 0.3, 1] as const;

/**
 * Closing act in the monopo register: the liquid mercury field returns as a
 * full-bleed organic frame under a monumental whisper-weight headline. The
 * composition is mostly negative space. A single sharp white inset carries the
 * waitlist form (passed in as children so this stays presentational); its hard
 * tonal contrast against the black frame is the only chrome. No accent colour,
 * no card shadow, no rounded box.
 */
export function CtaRidge({
  children,
  id,
}: {
  children: React.ReactNode;
  id?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const inView = useInView(ref, { once: true, margin: '-18%' });

  return (
    <section
      id={id}
      className="relative overflow-hidden bg-black text-white scroll-mt-24"
    >
      <MercuryField intensity={0.7} seed={4} />
      {/* Sink the type-side into black so the headline reads over the flow. */}
      <div className="absolute inset-0 bg-gradient-to-b from-black/80 via-black/55 to-black/80" />

      <div
        ref={ref}
        className="container-wide relative grid items-end gap-x-20 gap-y-16 py-32 md:grid-cols-12 md:py-52"
      >
        <motion.div
          initial={reduce ? false : { opacity: 0, y: 28 }}
          animate={inView ? { opacity: 1, y: 0 } : undefined}
          transition={{ duration: 1, ease: EASE }}
          className="reveal-ssr md:col-span-7"
        >
          <h2 className="mono-display max-w-3xl text-[clamp(2.9rem,8vw,6rem)] text-white">
            See the proof.
            <br />
            Then allocate.
          </h2>
          <p className="mono-body mt-12 max-w-md text-pretty text-[17px] text-white/70">
            Join the waitlist and you will be among the first when verified
            traders go live. We are pre-revenue and pre-license today. The
            verification engine and the first verified profiles already work.
            Real traders, an RIA partnership, and live trading come next.
          </p>
        </motion.div>

        <motion.div
          initial={reduce ? false : { opacity: 0, y: 20 }}
          animate={inView ? { opacity: 1, y: 0 } : undefined}
          transition={{ duration: 0.9, delay: 0.18, ease: EASE }}
          className="reveal-ssr md:col-span-5"
        >
          {/*
            The waitlist form is a token-driven component, so this white inset
            opts into the LIGHT token scope (the documented "section in the
            opposite mode" pattern) — otherwise the app-wide dark tokens make
            its ink near-white and invisible on white. The light theme's accent
            is the brand red, but this closing act is achromatic by design, so
            pin the accent to ink: the form's CTA + focus ring read near-black
            on white, no colour.
          */}
          <div
            className="light border border-line bg-canvas p-7 text-ink md:p-8"
            style={
              {
                '--brand': '43 43 43',
                '--accent-muted': '43 43 43',
              } as React.CSSProperties
            }
          >
            {children}
          </div>
        </motion.div>
      </div>
    </section>
  );
}
