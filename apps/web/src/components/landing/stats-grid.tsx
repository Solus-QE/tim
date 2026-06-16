'use client';

import { useRef } from 'react';
import Link from 'next/link';
import { motion, useInView, useReducedMotion } from 'framer-motion';
import { cn } from '@/lib/utils';

type Stat = {
  /** Numeric value to display, or null for a literal string fact. */
  value: number | null;
  /** Literal display string (e.g. "$0", "SHA-256", "100%"). */
  raw?: string;
  prefix?: string;
  label: string;
};

/** One tall hairline cell. A type tag ("Live" vs "Built in") sits over a quiet
 *  description, with the figure below. Measured live counts read in full ink;
 *  structural facts read in a quieter gray and stay static — so the tonal weight
 *  itself tells a measured number from a marketing constant, the monochrome way.
 *  Numbers are stated still and large (the reference never counts up). */
function Cell({ stat, delay }: { stat: Stat; delay: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: '-10%' });
  const reduce = useReducedMotion();
  const isLive = stat.value !== null;
  const figure = stat.raw ?? `${stat.prefix ?? ''}${(stat.value ?? 0).toLocaleString()}`;
  return (
    <motion.div
      ref={ref}
      initial={reduce ? false : { opacity: 0, y: 18 }}
      animate={inView ? { opacity: 1, y: 0 } : undefined}
      transition={{ duration: 0.8, delay, ease: [0.22, 1, 0.36, 1] }}
      className="reveal-ssr flex min-h-[clamp(18rem,38vh,24rem)] flex-col justify-between border-t border-white/10 py-11"
    >
      <div>
        {isLive ? (
          <span className="mono-eyebrow inline-flex items-center gap-2 text-neutral-300">
            <span className="h-1.5 w-1.5 rounded-full bg-white" aria-hidden />
            Live
          </span>
        ) : (
          <span className="mono-eyebrow text-neutral-400">Built in</span>
        )}
        <span className="mono-body mt-5 block max-w-[15rem] text-[15px] leading-snug text-neutral-400">
          {stat.label}
        </span>
      </div>
      <span
        className={cn(
          'mono-num mt-12 text-[clamp(4.5rem,10vw,9.5rem)]',
          isLive ? 'text-white' : 'text-neutral-500',
        )}
      >
        {figure}
      </span>
    </motion.div>
  );
}

/**
 * The "grid of numbers", monopo register: a sticky intro on the left, and on
 * the right two columns of tall hairline cells, the second column dropped half
 * a cell so the numerals stagger as you scroll. Measured live counts read in
 * full ink; structural facts read in a quieter gray and stay static, each tagged
 * so a measured number never masquerades as a marketing constant. Every figure
 * is honest — live platform counts and structural facts, never invented AUM.
 */
export function StatsGrid({
  chainTradeCount,
  verifiedTraderCount,
  anchorCount,
}: {
  chainTradeCount: number;
  verifiedTraderCount: number;
  anchorCount: number;
}) {
  const colA: Stat[] = [
    { value: chainTradeCount, label: 'Trades hashed into verification chains' },
    { value: anchorCount, label: 'Chain roots anchored to Bitcoin' },
    { value: null, raw: 'SHA-256', label: 'The cryptographic backbone' },
  ];
  const colB: Stat[] = [
    { value: verifiedTraderCount, label: 'Verified track records published' },
    { value: null, raw: '$0', label: 'Held in our custody, ever' },
    { value: null, raw: '100%', label: 'Re-derivable from the broker' },
  ];

  return (
    <section className="border-t border-white/10 bg-black">
      <div className="container-wide grid gap-x-24 gap-y-16 py-28 md:grid-cols-[minmax(0,22rem)_1fr] md:py-44 lg:gap-x-32">
        <div className="md:sticky md:top-28 md:self-start md:py-11">
          <p className="mono-eyebrow mb-8 text-neutral-400">By the numbers</p>
          <p className="mono-body text-pretty text-[21px] leading-relaxed text-neutral-300">
            What it buys you is a track record nobody can quietly edit. A trader
            connects a brokerage account; every fill is hashed into a chain and
            anchored to Bitcoin, so the record re-derives from broker history and
            any edit to the past shows. The cells marked{' '}
            <span className="text-white">Live</span> are pulled straight from the
            database; the rest are guarantees built into the platform, not
            marketing.
          </p>
          <Link
            href="/how-it-works"
            className="group mt-9 inline-flex w-fit items-center gap-2 text-[13px] font-medium uppercase tracking-[0.16em] text-white"
          >
            <span className="border-b border-white pb-1 transition-colors group-hover:border-transparent">
              How it works
            </span>
            <span aria-hidden className="inline-block transition-transform duration-300 group-hover:translate-x-1">
              {'→'}
            </span>
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-x-16 sm:grid-cols-2 lg:gap-x-24">
          <div className="flex flex-col">
            {colA.map((s, i) => (
              <Cell key={s.label} stat={s} delay={i * 0.06} />
            ))}
          </div>
          <div className="flex flex-col sm:mt-48">
            {colB.map((s, i) => (
              <Cell key={s.label} stat={s} delay={0.1 + i * 0.06} />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
