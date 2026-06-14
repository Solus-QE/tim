'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';

/**
 * Scroll-snap carousel of real product screenshots: the honest stand-in for
 * a customer-stories slider. Every frame is a genuine capture from
 * public/shots/ (seeded demo data, DEMO banner visible in the shots).
 *
 * Auto-advances like the reference, with the full WCAG 2.2.2 stop matrix:
 * paused on hover, focus, off-screen, and hidden tabs; stopped permanently
 * by any manual navigation; a visible stop/start control; and no autoplay
 * at all under prefers-reduced-motion.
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
        className="scrollbar-hide flex snap-x snap-mandatory gap-6 overflow-x-auto px-[max(1.5rem,calc((100vw-78rem)/2))] pb-2"
      >
        {SHOTS.map((s, i) => (
          <figure
            key={s.src}
            role="group"
            aria-roledescription="slide"
            aria-label={`${i + 1} of ${SHOTS.length}`}
            className="w-[85%] shrink-0 snap-start sm:w-[70%] lg:w-[55%]"
          >
            <div className="overflow-hidden rounded-xl border border-line bg-canvas-card shadow-soft">
              <div className="flex items-center gap-2 border-b border-line px-4 py-2.5">
                <span className="flex gap-1.5" aria-hidden>
                  <span className="h-2 w-2 rounded-full bg-ink/20" />
                  <span className="h-2 w-2 rounded-full bg-ink/20" />
                  <span className="h-2 w-2 rounded-full bg-ink/20" />
                </span>
                <span className="ml-2 font-mono text-[11px] text-ink-subtle">{s.url}</span>
              </div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={s.src} alt={s.alt} className="block w-full" loading="lazy" />
            </div>
            <figcaption className="mt-4 px-1">
              <p className="text-sm font-semibold text-ink">{s.title}</p>
              <p className="mt-1 max-w-md text-sm leading-relaxed text-ink-muted">{s.body}</p>
            </figcaption>
          </figure>
        ))}
      </div>

      <div className="container-wide mt-6 flex flex-wrap items-center gap-2.5">
        {canAutoplay && (
          <CarouselButton
            onClick={() => setStopped((s) => !s)}
            label={stopped ? 'Start automatic slide show' : 'Stop automatic slide show'}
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

        {/* Slide pips; the active one carries the autoplay progress fill. */}
        <div className="ml-1 flex items-center gap-1.5">
          {SHOTS.map((s, i) => (
            <button
              key={s.src}
              type="button"
              onClick={() => stopAndGo(i)}
              aria-label={`Go to slide ${i + 1}: ${s.title}`}
              aria-current={i === index ? 'true' : undefined}
              className={cn(
                'relative h-1.5 overflow-hidden rounded-full transition-all duration-300',
                i === index ? 'w-7 bg-ink/15' : 'w-1.5 bg-ink/15 hover:bg-ink/30',
              )}
            >
              {i === index && (
                <span
                  aria-hidden
                  className="absolute inset-y-0 left-0 rounded-full bg-accent"
                  style={
                    rotating
                      ? { animation: `carousel-progress ${INTERVAL_MS}ms linear forwards` }
                      : { width: '100%' }
                  }
                />
              )}
            </button>
          ))}
        </div>

        <span className="ml-2 text-[12px] text-ink-subtle">
          Real captures of the running app. Seeded demo data carries the DEMO banner.
        </span>
      </div>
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
      className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-line-strong text-ink-muted transition-colors hover:bg-ink/[0.06] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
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
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="h-4 w-4"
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
