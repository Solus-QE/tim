'use client';

import * as React from 'react';

/**
 * Cinematic, editorial gallery of real product screenshots: the honest stand-in
 * for a customer-stories slider, in the monopo register. Every frame is a
 * genuine capture from public/shots/ (seeded demo data, DEMO banner visible in
 * the shots). Shots sit large and full-bleed-ish on black with tiny tracked
 * gray micro-labels instead of carousel chrome. Framing is offset and
 * asymmetric, with most of the canvas given to the image and negative space.
 *
 * Auto-advances like the reference, with the full WCAG 2.2.2 stop matrix:
 * paused on hover, focus, off-screen, and hidden tabs; stopped permanently by
 * any manual navigation; a visible stop/start control; and no autoplay at all
 * under prefers-reduced-motion. The chrome is deliberately quiet: a thin
 * progress line and a numeric index, not a pip cluster.
 */
const SHOTS = [
  {
    src: '/shots/profile.png',
    alt: 'A verified trader profile on Sisul, showing re-derived metrics and an intact hash chain',
    url: 'sisul.app/t/demo-quantflow',
    title: 'A live trader profile',
    body: 'Metrics re-derived from the chain on every view. Seeded demo data while real applicants onboard, labeled as such.',
  },
  {
    src: '/shots/marketplace.png',
    alt: 'The Sisul marketplace listing verified algorithmic traders',
    url: 'sisul.app/marketplace',
    title: 'Browse verified traders',
    body: 'Every track record on the marketplace is re-derived from the chain. Filter by return, Sharpe, and drawdown.',
  },
  {
    src: '/shots/leaderboard.png',
    alt: 'The Sisul leaderboard ranking traders by risk-adjusted return',
    url: 'sisul.app/leaderboard',
    title: 'Ranked by risk-adjusted return',
    body: 'A public league table you can sort by return, Sharpe, or discipline. No login required to look.',
  },
  {
    src: '/shots/stress.png',
    alt: 'The Sisul stress lab replaying a strategy through market regimes',
    url: 'sisul.app/t/…/stress',
    title: 'Stress-test across regimes',
    body: 'Replay any strategy through curated historical and synthetic regimes before committing a dollar.',
  },
  {
    src: '/shots/verify.png',
    alt: 'The Sisul chain verification page showing an intact hash chain',
    url: 'sisul.app/verify',
    title: 'Verify every chain yourself',
    body: 'Re-run any chain and check the Bitcoin anchor independently. Trust nothing, verify everything.',
  },
];

const INTERVAL_MS = 6500;

const pad = (n: number) => String(n + 1).padStart(2, '0');

export function ShotCarousel() {
  const scrollerRef = React.useRef<HTMLDivElement>(null);
  const sectionRef = React.useRef<HTMLElement>(null);
  const [index, setIndex] = React.useState(0);
  // Autoplay intent: on unless reduced motion. Stopped = user took over.
  const [canAutoplay, setCanAutoplay] = React.useState(false);
  const [stopped, setStopped] = React.useState(false);
  const [suspended, setSuspended] = React.useState(false);
  const offscreen = React.useRef(false);

  React.useEffect(() => {
    setCanAutoplay(
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    );
  }, []);

  const stride = () => {
    const el = scrollerRef.current;
    if (!el || el.children.length < 2) return el?.clientWidth ?? 1;
    const a = (el.children[0] as HTMLElement).offsetLeft;
    const b = (el.children[1] as HTMLElement).offsetLeft;
    return Math.max(1, b - a);
  };

  const scrollToSlide = React.useCallback((i: number) => {
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollTo({ left: i * stride(), behavior: 'smooth' });
  }, []);

  // Keep `index` synced to manual swipes/scrolls.
  React.useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        setIndex(
          Math.max(
            0,
            Math.min(SHOTS.length - 1, Math.round(el.scrollLeft / stride())),
          ),
        );
      });
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      el.removeEventListener('scroll', onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  // Pause while off-screen.
  React.useEffect(() => {
    const host = sectionRef.current;
    if (!host) return;
    const io = new IntersectionObserver((entries) => {
      offscreen.current = !entries.some((e) => e.isIntersecting);
      setSuspended((s) => (offscreen.current ? true : s && false));
    });
    io.observe(host);
    return () => io.disconnect();
  }, []);

  const rotating = canAutoplay && !stopped && !suspended;

  // The autoplay clock.
  React.useEffect(() => {
    if (!rotating) return;
    const id = window.setInterval(() => {
      if (document.hidden || offscreen.current) return;
      setIndex((i) => {
        const next = (i + 1) % SHOTS.length;
        scrollToSlide(next);
        return next;
      });
    }, INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [rotating, scrollToSlide]);

  const stopAndGo = (i: number) => {
    setStopped(true);
    setIndex(i);
    scrollToSlide(i);
  };

  const active = SHOTS[index];

  return (
    <section
      ref={sectionRef}
      role="group"
      aria-roledescription="carousel"
      aria-label="Product screenshots"
      onPointerEnter={() => setSuspended(true)}
      onPointerLeave={() => setSuspended(offscreen.current)}
      onFocus={() => setSuspended(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
          setSuspended(offscreen.current);
        }
      }}
    >
      <div
        ref={scrollerRef}
        aria-live={rotating ? 'off' : 'polite'}
        onWheel={() => setStopped(true)}
        onTouchStart={() => setStopped(true)}
        onPointerDown={() => setStopped(true)}
        className="scrollbar-hide flex snap-x snap-mandatory gap-10 overflow-x-auto px-[max(1.5rem,calc((100vw-78rem)/2))] py-2 md:gap-16"
      >
        {SHOTS.map((s, i) => (
          <figure
            key={s.src}
            role="group"
            aria-roledescription="slide"
            aria-label={`${i + 1} of ${SHOTS.length}`}
            className="w-[88%] shrink-0 snap-start sm:w-[78%] lg:w-[68%]"
          >
            <div className="overflow-hidden border border-white/10 bg-neutral-950">
              {/* Intrinsic dimensions (shots are 2880x1536) let the browser
                  reserve the 15:8 box before load, so the frame never shifts. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={s.src}
                alt={s.alt}
                width={2880}
                height={1536}
                className="block h-auto w-full"
                loading="lazy"
              />
            </div>
            {/* Quiet editorial caption, offset to the left of the frame. */}
            <figcaption className="mt-6 flex flex-col gap-3 md:flex-row md:items-baseline md:justify-between">
              <div className="max-w-md">
                <p className="mono-head text-[clamp(1.15rem,2vw,1.5rem)] text-white">
                  {s.title}
                </p>
                <p className="mono-body mt-3 text-[14px] text-neutral-400">
                  {s.body}
                </p>
              </div>
              <span className="mono-eyebrow shrink-0 text-[10px] text-neutral-400 md:pl-8 md:text-right">
                {s.url}
              </span>
            </figcaption>
          </figure>
        ))}
      </div>

      {/* Minimal chrome line: numeric index, a single hairline progress track,
          and quiet ghost controls. No pip cluster, no browser frame. */}
      <div className="container-wide mt-12 flex items-center gap-6">
        <span className="mono-num shrink-0 text-[15px] text-neutral-400" aria-hidden>
          <span className="text-white">{pad(index)}</span>
          <span className="px-1.5 text-neutral-700">/</span>
          {pad(SHOTS.length - 1)}
        </span>

        {/* The progress track doubles as the active-slide indicator. */}
        <div className="relative h-px flex-1 bg-white/10">
          <span
            aria-hidden
            key={`${index}-${rotating}`}
            className="absolute inset-y-0 left-0 w-full origin-left bg-white"
            style={
              rotating
                ? {
                    transform: 'scaleX(0)',
                    animation: `carousel-progress ${INTERVAL_MS}ms linear forwards`,
                  }
                : {
                    transform: `scaleX(${(index + 1) / SHOTS.length})`,
                    transition: 'transform 600ms cubic-bezier(0.16,1,0.3,1)',
                  }
            }
          />
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {canAutoplay && (
            <CarouselButton
              onClick={() => setStopped((s) => !s)}
              label={
                stopped
                  ? 'Start automatic slide show'
                  : 'Stop automatic slide show'
              }
            >
              {stopped ? <PlayIcon /> : <PauseIcon />}
            </CarouselButton>
          )}
          <CarouselButton
            onClick={() => stopAndGo((index - 1 + SHOTS.length) % SHOTS.length)}
            label="Previous screenshot"
          >
            <ChevronIcon dir={-1} />
          </CarouselButton>
          <CarouselButton
            onClick={() => stopAndGo((index + 1) % SHOTS.length)}
            label="Next screenshot"
          >
            <ChevronIcon dir={1} />
          </CarouselButton>
        </div>
      </div>

      <p className="container-wide mt-5 text-[12px] text-neutral-400">
        Real captures of the running app, currently {pad(index)} of{' '}
        {pad(SHOTS.length - 1)}: {active?.title ?? ''}. Seeded demo data carries
        the DEMO banner.
      </p>
    </section>
  );
}

function CarouselButton({
  onClick,
  label,
  children,
}: {
  onClick: () => void;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="inline-flex h-10 w-10 items-center justify-center text-neutral-400 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/50"
    >
      {children}
    </button>
  );
}

function ChevronIcon({ dir }: { dir: 1 | -1 }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.25"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="h-5 w-5"
    >
      {dir === -1 ? <path d="m15 18-6-6 6-6" /> : <path d="m9 18 6-6-6-6" />}
    </svg>
  );
}

function PauseIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="h-4 w-4">
      <rect x="7" y="6" width="3.5" height="12" rx="1" />
      <rect x="13.5" y="6" width="3.5" height="12" rx="1" />
    </svg>
  );
}

function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="h-4 w-4">
      <path d="M8 5.5v13a1 1 0 0 0 1.52.86l10-6.5a1 1 0 0 0 0-1.72l-10-6.5A1 1 0 0 0 8 5.5z" />
    </svg>
  );
}
