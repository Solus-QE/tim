'use client';

import { useRef } from 'react';
import Link from 'next/link';
import { motion, useInView, useReducedMotion } from 'framer-motion';
import { shortHash } from '@/lib/utils';
import type { ChainTickerEntry } from '@/lib/traders';
import { MercuryField } from './mercury-field';

/** Scatter coordinates tracing a loose, asymmetric drift across the frame,
 *  mirroring the reference's scattered map. Index-aligned to the (up to six)
 *  anchors. Kept off the dead-centre so the field reads as deliberate, not
 *  gridded. */
const SPOTS = [
  { left: '8%', top: '34%', rot: -5 },
  { left: '27%', top: '70%', rot: 4 },
  { left: '44%', top: '46%', rot: -3 },
  { left: '61%', top: '74%', rot: 5 },
  { left: '76%', top: '40%', rot: -4 },
  { left: '90%', top: '64%', rot: 6 },
];

const EASE = [0.16, 1, 0.3, 1] as const;

function AnchorCard({ e }: { e: ChainTickerEntry }) {
  return (
    <Link
      href={`/verify/${e.publicSlug}`}
      className="block w-[clamp(10.5rem,14vw,12.5rem)] border border-white/10 bg-white/[0.015] p-4 transition-colors duration-500 hover:border-white/35 hover:bg-white/[0.04] hover:rotate-0"
    >
      <div className="flex items-center justify-between">
        <span className="text-[12px] font-medium tracking-tight text-white/90">
          {e.publicSlug}
        </span>
        <span
          className={`h-[6px] w-[6px] rounded-full ${
            e.confirmed ? 'bg-white' : 'border border-white/40'
          }`}
          aria-hidden
        />
      </div>
      <p className="nums mt-4 text-[10px] leading-relaxed text-white/35">
        root {shortHash(e.rootHash)}
        <br />
        head #{e.tradeRangeEnd} · {e.anchoredAt.toISOString().slice(0, 10)}
      </p>
      <p className="mono-eyebrow mt-3 flex items-center gap-2 text-[9px]">
        <span className={e.confirmed ? 'text-white/70' : 'text-white/35'}>
          {e.confirmed ? 'BTC confirmed' : 'BTC pending'}
        </span>
        {e.isDemoSeed && <span className="text-white/40">DEMO</span>}
      </p>
    </Link>
  );
}

/**
 * The "reach" act, honest-content adaptation of the reference's scattered map,
 * set as a full-bleed black immersive frame (monopo register). A small tracked
 * eyebrow and one quiet whisper statement sit over a field of small rotated
 * tiles, each a real verification anchor drifting along an asymmetric path and
 * rising into place on view. Status is carried by a filled vs hollow dot, never
 * colour. Renders nothing when no anchors exist (never a fake field). On narrow
 * screens the scatter collapses to a horizontal scroller.
 */
export function AnchorScatter({ entries }: { entries: ChainTickerEntry[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const inView = useInView(ref, { once: true, margin: '-15%' });

  if (entries.length === 0) return null;
  const shown = entries.slice(0, SPOTS.length);

  return (
    <section ref={ref} className="relative overflow-hidden bg-black text-white">
      <MercuryField intensity={0.4} seed={11} />
      <div className="absolute inset-0 bg-black/50" />
      <div className="container-wide relative z-10 pt-32 text-center md:pt-44">
        <p className="mono-eyebrow text-white/40">Anchored to Bitcoin</p>
        <p className="mono-display mx-auto mt-10 max-w-3xl text-[clamp(1.85rem,4.4vw,3.4rem)] text-white/90">
          Every verified record is written into Bitcoin, so a track record
          cannot be quietly rewritten later.
        </p>
      </div>

      {/* Desktop scatter field */}
      <div className="container-wide relative z-10 hidden md:block">
        <div className="relative mx-auto h-[clamp(24rem,36vw,32rem)] w-full">
          {shown.map((e, i) => {
            const spot = SPOTS[i] ?? SPOTS[0];
            if (!spot) return null;
            return (
              <motion.div
                key={`${e.publicSlug}-${e.rootHash}`}
                initial={
                  reduce ? false : { opacity: 0, y: 32, rotate: spot.rot * 1.8 }
                }
                animate={
                  inView ? { opacity: 1, y: 0, rotate: spot.rot } : undefined
                }
                transition={{ duration: 1, delay: i * 0.1, ease: EASE }}
                style={{ left: spot.left, top: spot.top }}
                className="reveal-ssr absolute -translate-x-1/2"
              >
                <AnchorCard e={e} />
              </motion.div>
            );
          })}
        </div>
      </div>

      {/* Mobile fallback: a quiet horizontal scroller */}
      <div className="scrollbar-hide relative z-10 mt-12 flex gap-4 overflow-x-auto px-6 pb-20 md:hidden">
        {shown.map((e) => (
          <div key={`${e.publicSlug}-${e.rootHash}`} className="shrink-0">
            <AnchorCard e={e} />
          </div>
        ))}
      </div>
    </section>
  );
}
