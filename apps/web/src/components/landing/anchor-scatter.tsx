'use client';

import { useRef } from 'react';
import Link from 'next/link';
import { motion, useInView, useReducedMotion } from 'framer-motion';
import { shortHash } from '@/lib/utils';
import type { ChainTickerEntry } from '@/lib/traders';
import { MercuryField } from './mercury-field';

/** Scatter coordinates tracing a gentle upward arc, mirroring the reference's
 *  scattered card field. Index-aligned to the (up to six) anchors. */
const SPOTS = [
  { left: '3%', top: '40%', rot: -7 },
  { left: '20%', top: '64%', rot: 5 },
  { left: '38%', top: '75%', rot: -4 },
  { left: '56%', top: '62%', rot: 6 },
  { left: '72%', top: '42%', rot: -6 },
  { left: '86%', top: '22%', rot: 8 },
];

const EASE = [0.22, 1, 0.36, 1] as const;

function AnchorCard({ e }: { e: ChainTickerEntry }) {
  return (
    <Link
      href={`/verify/${e.publicSlug}`}
      className="block w-[clamp(11rem,15vw,13.5rem)] rounded-none border border-white/15 bg-white/[0.02] p-4 transition-colors duration-300 hover:border-white/45 hover:bg-white/[0.05] hover:rotate-0"
    >
      <div className="flex items-center justify-between">
        <span className="text-[13px] font-medium tracking-tight text-white">
          {e.publicSlug}
        </span>
        <span
          className={`h-[7px] w-[7px] rounded-full ${
            e.confirmed ? 'bg-white' : 'border border-white/50'
          }`}
          aria-hidden
        />
      </div>
      <p className="nums mt-3 text-[11px] leading-relaxed text-white/45">
        root {shortHash(e.rootHash)}
        <br />
        head #{e.tradeRangeEnd} · {e.anchoredAt.toISOString().slice(0, 10)}
      </p>
      <p className="mt-2 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.16em]">
        <span className={e.confirmed ? 'text-white' : 'text-white/45'}>
          {e.confirmed ? 'BTC confirmed' : 'BTC pending'}
        </span>
        {e.isDemoSeed && <span className="text-white/55">DEMO</span>}
      </p>
    </Link>
  );
}

/**
 * The "reach" act, honest-content adaptation of the reference's scattered map,
 * set as a full-bleed black immersive frame (monopo register). One large white
 * statement over a field of small rotated tiles — each a real verification
 * anchor scattered along an arc, rising into place on view. Status is carried by
 * a filled vs hollow dot, never color. Renders nothing when no anchors exist
 * (never a fake field). On narrow screens the scatter collapses to a horizontal
 * scroller.
 */
export function AnchorScatter({ entries }: { entries: ChainTickerEntry[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const inView = useInView(ref, { once: true, margin: '-15%' });

  if (entries.length === 0) return null;
  const shown = entries.slice(0, SPOTS.length);

  return (
    <section ref={ref} className="relative overflow-hidden bg-black text-white">
      <MercuryField intensity={0.45} seed={11} />
      <div className="absolute inset-0 bg-black/40" />
      <div className="container-wide relative z-10 py-28 text-center md:py-40">
        <p className="mono-display mx-auto max-w-4xl text-[clamp(1.95rem,4.6vw,3.6rem)] text-white">
          Every verified record is written into Bitcoin, so a track record cannot
          be quietly rewritten later.
        </p>
      </div>

      {/* Desktop scatter field */}
      <div className="container-wide relative z-10 hidden md:block">
        <div className="relative mx-auto h-[clamp(22rem,34vw,30rem)] w-full">
          {shown.map((e, i) => {
            const spot = SPOTS[i] ?? SPOTS[0];
            if (!spot) return null;
            return (
              <motion.div
                key={`${e.publicSlug}-${e.rootHash}`}
                initial={reduce ? false : { opacity: 0, y: 28, rotate: spot.rot * 1.6 }}
                animate={
                  inView
                    ? { opacity: 1, y: 0, rotate: spot.rot }
                    : undefined
                }
                transition={{ duration: 0.8, delay: i * 0.08, ease: EASE }}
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
      <div className="scrollbar-hide relative z-10 flex gap-4 overflow-x-auto px-6 pb-16 md:hidden">
        {shown.map((e) => (
          <div key={`${e.publicSlug}-${e.rootHash}`} className="shrink-0">
            <AnchorCard e={e} />
          </div>
        ))}
      </div>
    </section>
  );
}
