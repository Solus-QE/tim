'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AnimatePresence,
  motion,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useTransform,
} from 'framer-motion';

type Pillar = {
  title: string;
  href: string;
  img: string;
  blurb: string;
  stats: { label: string; value: string }[];
};

const PILLARS: Pillar[] = [
  {
    title: 'Verification',
    href: '/how-it-works',
    img: '/landing/macro-1.png',
    blurb:
      'Every fill is pulled from the broker and hashed together with the fill before it. The chain root is anchored to Bitcoin, so a track record is something anyone can re-derive.',
    stats: [
      { label: 'Method', value: 'SHA-256' },
      { label: 'Anchor', value: 'Bitcoin' },
      { label: 'Scope', value: 'Full history' },
      { label: 'Broker access', value: 'Read-only' },
    ],
  },
  {
    title: 'Mirroring',
    href: '/how-it-works',
    img: '/landing/macro-2.png',
    blurb:
      'Each investor account follows the trader position for position, scaled to its own size. The math is exactly proportional, so your equity curve is the trader’s curve.',
    stats: [
      { label: 'Basis', value: 'Proportional' },
      { label: 'Custody', value: 'Your account' },
      { label: 'Execution', value: 'Alpaca' },
      { label: 'Stage', value: 'Paper' },
    ],
  },
  {
    title: 'Stress Lab',
    href: '/marketplace',
    img: '/landing/macro-3.png',
    blurb:
      'Replay any strategy through curated market regimes before a dollar moves. Four investor archetypes read the same result and disagree in the open — the spread is the point.',
    stats: [
      { label: 'Regimes', value: '6' },
      { label: 'Personas', value: '4' },
      { label: 'Engine', value: 'Deterministic' },
      { label: 'LLM', value: 'None' },
    ],
  },
  {
    title: 'Performance fees',
    href: '/how-it-works',
    img: '/landing/macro-4.png',
    blurb:
      'Fees accrue only on profits above a high-watermark. Never on deposits, never on losses. Lose money and you pay nothing; you never pay twice for the same gain.',
    stats: [
      { label: 'Model', value: 'High-watermark' },
      { label: 'On deposits', value: '$0' },
      { label: 'On losses', value: '$0' },
      { label: 'Alignment', value: 'Full' },
    ],
  },
];

const N = PILLARS.length;
const EASE = [0.16, 1, 0.3, 1] as const;
const SHAPE_T = { duration: 0.7, ease: EASE };

/** Per-strategy geometry for the two offset blocks, expressed as pure
 *  transforms (translate + scale) on a full-stage base so the morph is
 *  GPU-composited with no per-frame layout. Each block fills the stage box, so
 *  x/y (translate) read as percentages of the stage, and scaleX/scaleY are the
 *  block's fraction of it; transform-origin is the top-left corner. The blocks
 *  slide and resize between states as one continuous photo passes through them. */
const BLOCK_CFG = [
  {
    b1: { x: '0%', y: '6%', scaleX: 0.6, scaleY: 0.34 },
    b2: { x: '34%', y: '50%', scaleX: 0.6, scaleY: 0.42 },
  },
  {
    b1: { x: '6%', y: '4%', scaleX: 0.5, scaleY: 0.48 },
    b2: { x: '46%', y: '47%', scaleX: 0.48, scaleY: 0.46 },
  },
  {
    b1: { x: '4%', y: '2%', scaleX: 0.4, scaleY: 0.74 },
    b2: { x: '50%', y: '44%', scaleX: 0.46, scaleY: 0.4 },
  },
  {
    b1: { x: '16%', y: '12%', scaleX: 0.66, scaleY: 0.3 },
    b2: { x: '2%', y: '48%', scaleX: 0.62, scaleY: 0.4 },
  },
];

/**
 * The signature pinned act, monopo register. As you scroll a tall section, a
 * near-black gallery stage stays fixed while two offset NEAR-WHITE blocks slide
 * and resize through four arrangements; one continuous grayscale macro photo
 * passes across the negative space via mix-blend-multiply (the photo darkens the
 * pale planes, so it reads only where the blocks are, never on the black
 * canvas); a giant ghost word glows faintly behind; and the left tab-nav +
 * bottom-left blurb + bottom-right stats cross-fade per strategy. Achromatic —
 * pale planes, organic grayscale form, white structure, all on black. A
 * cinematic dark gallery wall, never a white slide. Honest, structural stats
 * only. Reduced motion / narrow viewports collapse to a readable dark list.
 */
export function PillarsSequence() {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const [active, setActive] = useState(0);
  // The pinned, scroll-jacked act only works with room to breathe; on narrow
  // viewports we fall back to the same readable list as reduced motion. Starts
  // true so SSR and first client render agree, then corrects on mount.
  const [isDesktop, setIsDesktop] = useState(true);
  useEffect(() => {
    const mql = window.matchMedia('(min-width: 768px)');
    const sync = () => setIsDesktop(mql.matches);
    sync();
    mql.addEventListener('change', sync);
    return () => mql.removeEventListener('change', sync);
  }, []);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start start', 'end end'],
  });

  const imgY = useTransform(scrollYProgress, [0, 1], ['-9%', '9%']);
  const stageY = useTransform(scrollYProgress, [0, 1], ['1.5%', '-1.5%']);
  // The "scroll to advance" hint only earns its place on first entry; it fades
  // the instant the reader starts moving through the act.
  const hintOpacity = useTransform(scrollYProgress, [0, 0.06], [1, 0]);

  useMotionValueEvent(scrollYProgress, 'change', (v) => {
    setActive(Math.min(N - 1, Math.max(0, Math.floor(v * N + 0.0001))));
  });

  const current = PILLARS[active] ?? PILLARS[0];
  const cfg = BLOCK_CFG[active] ?? BLOCK_CFG[0];

  const goTo = (i: number) => {
    const el = ref.current;
    if (!el) return;
    const segPx = el.offsetHeight / N;
    const top = el.offsetTop + i * segPx + segPx * 0.4;
    const lenis = (window as unknown as { __lenis?: { scrollTo: (t: number) => void } }).__lenis;
    if (lenis) lenis.scrollTo(top);
    else window.scrollTo({ top, behavior: 'smooth' });
  };

  if (!current || !cfg) return null;

  // Reduced motion or narrow viewport: a plain readable list, no scroll-jack.
  if (reduce || !isDesktop) {
    return (
      <section id="pillars" className="border-t border-white/10 bg-neutral-950">
        <div className="container-wide py-24 md:py-32">
          <p className="mono-eyebrow mb-12 text-neutral-400">What it does</p>
          <div className="grid gap-12 md:grid-cols-2">
            {PILLARS.map((p) => (
              <div key={p.title} className="border-t border-white/15 pt-6">
                <h3 className="mono-head text-2xl text-white">{p.title}</h3>
                <p className="mt-3 max-w-md text-sm leading-relaxed text-neutral-400">
                  {p.blurb}
                </p>
                <dl className="mt-5 grid grid-cols-2 gap-x-8 gap-y-2">
                  {p.stats.map((st) => (
                    <div key={st.label} className="flex justify-between gap-4 border-b border-white/10 py-1.5">
                      <dt className="mono-eyebrow text-neutral-400">{st.label}</dt>
                      <dd className="text-sm font-medium text-white">{st.value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            ))}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      id="pillars"
      ref={ref}
      className="relative border-t border-white/10 bg-black"
      style={{ height: `${N * 120}svh` }}
    >
      <div className="sticky top-0 h-[100svh] overflow-hidden bg-black">
        {/* Giant ghost word behind everything */}
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <AnimatePresence mode="wait">
            <motion.span
              key={current.title}
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -24 }}
              transition={{ duration: 0.6, ease: EASE }}
              className="mono-head whitespace-nowrap px-4 text-center text-[clamp(3rem,15vw,15rem)] text-white/[0.05]"
            >
              {current.title}
            </motion.span>
          </AnimatePresence>
        </div>

        {/* Morphing black blocks with one grayscale macro photo passing through */}
        <motion.div
          style={{ y: stageY }}
          className="pointer-events-none absolute inset-0 grid place-items-center"
        >
          <div className="relative h-[min(66vh,580px)] w-[min(82vw,760px)]">
            {/* Two offset pale planes on the black canvas. One is full near-white,
                one a mid-gray, so the forms read as overlapping gallery slabs.
                The grayscale photo below blends into them via multiply: it
                darkens the pale planes (revealing the image inside the forms)
                and vanishes against the surrounding black. */}
            <motion.div
              animate={cfg.b1}
              transition={SHAPE_T}
              className="absolute inset-0 origin-top-left bg-neutral-100"
            />
            <motion.div
              animate={cfg.b2}
              transition={SHAPE_T}
              className="absolute inset-0 origin-top-left bg-neutral-400"
            />
            <AnimatePresence>
              <motion.img
                key={current.img}
                src={current.img}
                alt=""
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.7, ease: EASE }}
                style={reduce ? undefined : { y: imgY }}
                className="absolute inset-0 h-full w-full object-contain grayscale [mix-blend-mode:multiply]"
              />
            </AnimatePresence>
          </div>
        </motion.div>

        {/* Foreground UI */}
        <div className="container-hero relative flex h-full w-full flex-col pb-12 pt-28 md:pt-32">
          <div>
            <nav className="flex flex-col gap-2.5" aria-label="Platform pillars">
              {PILLARS.map((p, i) => (
                <button
                  key={p.title}
                  type="button"
                  onClick={() => goTo(i)}
                  aria-current={i === active ? 'true' : undefined}
                  className={`group flex w-fit cursor-pointer items-center gap-3 py-1.5 text-[15px] tracking-tight transition-colors duration-300 ${
                    i === active ? 'font-medium text-white' : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  <span
                    className={`h-px transition-all duration-300 ${
                      i === active
                        ? 'w-7 bg-white'
                        : 'w-2.5 bg-neutral-600 group-hover:w-5 group-hover:bg-white'
                    }`}
                  />
                  {p.title}
                </button>
              ))}
            </nav>

            {/* In-act progress: a thin track fills as you scroll the four
                pillars, ticked per pillar with a position counter, so the held
                viewport reads as an advanceable sequence, not a stuck page. A
                first-entry hint says how to move it, then fades on the first
                scroll. */}
            <div className="mt-7 flex items-center gap-4">
              <div className="relative h-px w-40 bg-white/15 sm:w-48">
                <motion.div
                  style={{ scaleX: scrollYProgress }}
                  className="absolute inset-0 origin-left bg-white"
                />
                {PILLARS.slice(1).map((_, i) => (
                  <span
                    key={i}
                    style={{ left: `${((i + 1) / N) * 100}%` }}
                    className="absolute top-1/2 h-1.5 w-px -translate-y-1/2 bg-white/25"
                  />
                ))}
              </div>
              <span className="nums text-[11px] text-neutral-400" aria-hidden>
                {String(active + 1).padStart(2, '0')} / {String(N).padStart(2, '0')}
              </span>
              <motion.span
                style={{ opacity: hintOpacity }}
                className="hidden items-center gap-1.5 text-[10px] uppercase tracking-[0.24em] text-neutral-400 sm:flex"
              >
                Scroll to advance
                <motion.span
                  aria-hidden
                  animate={{ y: [0, 3, 0] }}
                  transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
                  className="inline-block"
                >
                  ↓
                </motion.span>
              </motion.span>
            </div>
          </div>

          <div className="mt-auto flex flex-col gap-10 md:flex-row md:items-end md:justify-between">
            <AnimatePresence mode="wait">
              <motion.div
                key={current.blurb}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.45, ease: EASE }}
                className="max-w-sm"
              >
                <p className="mono-body text-[16px] leading-snug text-neutral-300">
                  {current.blurb}
                </p>
                <Link
                  href={current.href}
                  className="group mt-4 inline-flex items-center gap-2 text-[12px] font-medium uppercase tracking-[0.16em] text-white"
                >
                  <span className="border-b border-white/60 pb-0.5 transition-colors group-hover:border-transparent">
                    Know more
                  </span>
                  <span aria-hidden className="inline-block transition-transform duration-300 group-hover:translate-x-1">
                    {'→'}
                  </span>
                </Link>
              </motion.div>
            </AnimatePresence>

            <AnimatePresence mode="wait">
              <motion.dl
                key={current.title + '-stats'}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.45, ease: EASE }}
                className="flex flex-col gap-3.5 text-right"
              >
                {current.stats.map((st) => (
                  <div key={st.label} className="flex flex-col items-end">
                    <dt className="mono-eyebrow text-neutral-400">
                      {st.label}
                    </dt>
                    <dd className="mt-1 text-[16px] font-medium text-white">
                      {st.value}
                    </dd>
                  </div>
                ))}
              </motion.dl>
            </AnimatePresence>
          </div>
        </div>
      </div>
    </section>
  );
}
