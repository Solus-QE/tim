'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { animate, motion, useInView, useReducedMotion } from 'framer-motion';

// SSR-safe layout effect: run before paint on the client, no-op on the server.
const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

type Stat = {
  /** Numeric target to count up to, or null for a literal string. */
  value: number | null;
  /** Literal display string (e.g. "$0", "SHA-256", "100%"). */
  raw?: string;
  prefix?: string;
  label: string;
};

function Counter({ stat }: { stat: Stat }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: '-12%' });
  const reduce = useReducedMotion();
  // Render the real figure on the server and for no-JS visitors. With JS, the
  // count-up resets to "0" before paint (below) and animates up on view.
  const [display, setDisplay] = useState(
    stat.value === null ? '' : stat.value.toLocaleString(),
  );

  useIsoLayoutEffect(() => {
    if (stat.value === null || reduce) return;
    setDisplay('0');
  }, [reduce, stat.value]);

  useEffect(() => {
    if (stat.value === null || reduce || !inView) return;
    const controls = animate(0, stat.value, {
      duration: 1.6,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (v) => setDisplay(Math.round(v).toLocaleString()),
    });
    return () => controls.stop();
  }, [inView, reduce, stat.value]);

  if (stat.raw) return <span ref={ref}>{stat.raw}</span>;
  return (
    <span ref={ref}>
      {stat.prefix}
      {display}
    </span>
  );
}

/** One tall bordered cell: a quiet label on top, a big red serif numeral below.
 *  The cell fades in on view; the numeral counts up. */
function Cell({ stat, delay }: { stat: Stat; delay: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: '-10%' });
  const reduce = useReducedMotion();
  return (
    <motion.div
      ref={ref}
      initial={reduce ? false : { opacity: 0, y: 16 }}
      animate={inView ? { opacity: 1, y: 0 } : undefined}
      transition={{ duration: 0.7, delay, ease: [0.22, 1, 0.36, 1] }}
      className="reveal-ssr flex min-h-[clamp(15rem,30vh,19rem)] flex-col justify-between border-t border-line py-8"
    >
      <span className="max-w-[15rem] text-[15px] leading-snug text-ink-muted">
        {stat.label}
      </span>
      <span className="serif-num mt-10 text-[clamp(3.5rem,7vw,6.5rem)] text-accent">
        <Counter stat={stat} />
      </span>
    </motion.div>
  );
}

/**
 * The Tresmares "grid of numbers": a sticky intro on the left, and on the right
 * two columns of tall hairline-bordered cells, the second column dropped half a
 * cell so the numerals stagger as you scroll. Each cell sets a quiet label over
 * a large red serif numeral. Every figure is honest — live platform counts and
 * structural facts, never invented AUM.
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
    <section className="border-t border-line">
      <div className="container-wide grid gap-x-16 gap-y-12 py-24 md:grid-cols-[minmax(0,21rem)_1fr] md:py-32">
        <div className="md:sticky md:top-28 md:self-start md:py-8">
          <p className="kicker-accent mb-6">By the numbers</p>
          <p className="text-pretty text-[19px] leading-snug text-ink">
            Built pre-license as a verification engine first. A trader connects a
            brokerage account, every fill is hashed into a chain, and the chain is
            anchored to Bitcoin. The figures here are live from the database, not
            marketing.
          </p>
          <Link
            href="/how-it-works"
            className="group mt-7 inline-flex w-fit items-center border-b border-ink pb-1 text-sm font-medium text-ink transition-colors hover:border-accent-muted hover:text-accent-muted"
          >
            How it works
            <span className="ml-2 inline-block transition-transform duration-300 group-hover:translate-x-1">
              {'→'}
            </span>
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-x-14 sm:grid-cols-2">
          <div className="flex flex-col">
            {colA.map((s, i) => (
              <Cell key={s.label} stat={s} delay={i * 0.06} />
            ))}
          </div>
          <div className="flex flex-col sm:mt-32">
            {colB.map((s, i) => (
              <Cell key={s.label} stat={s} delay={0.1 + i * 0.06} />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
