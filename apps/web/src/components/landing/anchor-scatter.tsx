'use client';

import { useRef } from 'react';
import Link from 'next/link';
import { motion, useInView, useReducedMotion } from 'framer-motion';
import { shortHash } from '@/lib/utils';
import type { ChainTickerEntry } from '@/lib/traders';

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
      className="card-hover block w-[clamp(11rem,15vw,13.5rem)] rounded-md border border-line bg-canvas-card p-4 shadow-soft hover:rotate-0"
    >
      <div className="flex items-center justify-between">
        <span className="text-[13px] font-medium tracking-tight text-ink">
          {e.publicSlug}
        </span>
        <span
          className={`dot rounded-full ${e.confirmed ? 'bg-success' : 'bg-ink-subtle'}`}
          aria-hidden
        />
      </div>
      <p className="nums mt-3 text-[11px] leading-relaxed text-ink-subtle">
        root {shortHash(e.rootHash)}
        <br />
        head #{e.tradeRangeEnd} · {e.anchoredAt.toISOString().slice(0, 10)}
      </p>
      <p className="mt-2 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.16em]">
        <span className={e.confirmed ? 'text-success' : 'text-ink-subtle'}>
          {e.confirmed ? 'BTC confirmed' : 'BTC pending'}
        </span>
        {e.isDemoSeed && <span className="text-warn">DEMO</span>}
      </p>
    </Link>
  );
}

/**
 * The "reach" act, honest-content adaptation of the reference's scattered map.
 * One large centered statement with a single red phrase, over a field of small
 * rotated cards — each a real verification anchor scattered along an arc, rising
 * into place on view. Renders nothing when no anchors exist (never a fake
 * field). On narrow screens the scatter collapses to a horizontal scroller.
 */
export function AnchorScatter({ entries }: { entries: ChainTickerEntry[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const inView = useInView(ref, { once: true, margin: '-15%' });

  if (entries.length === 0) return null;
  const shown = entries.slice(0, SPOTS.length);

  return (
    <section ref={ref} className="overflow-hidden border-t border-line bg-canvas-alt">
      <div className="container-wide py-24 text-center md:py-32">
        <p className="kicker-accent mb-10">Anchored to Bitcoin</p>
        <p className="statement mx-auto max-w-4xl text-balance text-ink">
          Every verified record is{' '}
          <span className="text-accent">written into Bitcoin</span>, so a track
          record cannot be quietly rewritten later.
        </p>
      </div>

      {/* Desktop scatter field */}
      <div className="container-wide hidden md:block">
        <div className="relative mx-auto h-[clamp(22rem,34vw,30rem)] w-full">
          {shown.map((e, i) => {
            const spot = SPOTS[i] ?? SPOTS[0];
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
                className="absolute -translate-x-1/2"
              >
                <AnchorCard e={e} />
              </motion.div>
            );
          })}
        </div>
      </div>

      {/* Mobile fallback: a quiet horizontal scroller */}
      <div className="scrollbar-hide flex gap-4 overflow-x-auto px-6 pb-16 md:hidden">
        {shown.map((e) => (
          <div key={`${e.publicSlug}-${e.rootHash}`} className="shrink-0">
            <AnchorCard e={e} />
          </div>
        ))}
      </div>
    </section>
  );
}
