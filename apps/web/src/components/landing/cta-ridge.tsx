'use client';

import { useRef } from 'react';
import { motion, useReducedMotion, useInView } from 'framer-motion';
import { MercuryField } from './mercury-field';

/**
 * Closing act in the monopo register: the liquid mercury field returns as a
 * full-bleed organic frame, with a large whisper-weight white headline on the
 * left and a single floating white conversion card on the right. The waitlist
 * form is passed in as children so this stays presentational. The contrast
 * between the colour-on-black frame and the white card is the composition.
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
    <section id={id} className="relative overflow-hidden bg-black text-white scroll-mt-24">
      <MercuryField intensity={0.85} seed={4} />
      {/* Darken the left so the headline reads over the flow. */}
      <div className="absolute inset-0 bg-gradient-to-r from-black via-black/60 to-black/15" />

      <div
        ref={ref}
        className="container-wide relative grid items-center gap-x-16 gap-y-12 py-28 md:grid-cols-12 md:py-44"
      >
        <motion.div
          initial={reduce ? false : { opacity: 0, y: 30 }}
          animate={inView ? { opacity: 1, y: 0 } : undefined}
          transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
          className="reveal-ssr md:col-span-7"
        >
          <p className="mono-eyebrow text-white/55">Next</p>
          <h2 className="mono-display mt-6 max-w-2xl text-[clamp(2.75rem,7.5vw,5.5rem)] text-white">
            See the proof.
            <br />
            Then allocate.
          </h2>
          <p className="mono-body mt-8 max-w-md text-pretty text-[17px] text-white/65">
            Join the waitlist and you will be among the first when verified
            traders go live. We are pre-revenue and pre-license today: the
            verification engine and the first verified profiles already work;
            real traders, an RIA partnership, and live trading come next.
          </p>
        </motion.div>

        <motion.div
          initial={reduce ? false : { opacity: 0, y: 24 }}
          animate={inView ? { opacity: 1, y: 0 } : undefined}
          transition={{ duration: 0.8, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
          className="reveal-ssr md:col-span-5"
        >
          <div className="rounded-none border border-white/10 bg-white p-6 md:p-7">
            {children}
          </div>
        </motion.div>
      </div>
    </section>
  );
}
