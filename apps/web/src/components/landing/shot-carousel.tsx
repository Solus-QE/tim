'use client';

import * as React from 'react';

/**
 * Scroll-snap carousel of real product screenshots: the honest stand-in for
 * a customer-stories slider. Every frame is a genuine capture from
 * public/shots/ (seeded demo data, DEMO banner visible in the shots).
 */
const SHOTS = [
  {
    src: '/shots/profile.png',
    alt: 'A verified trader profile on Sisul, showing re-derived metrics and an intact hash chain',
    url: 'sisul.app/t/vega-edge',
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

export function ShotCarousel() {
  const ref = React.useRef<HTMLDivElement>(null);

  const scroll = (dir: 1 | -1) => {
    const el = ref.current;
    if (!el) return;
    el.scrollBy({ left: dir * Math.round(el.clientWidth * 0.75), behavior: 'smooth' });
  };

  return (
    <div>
      <div
        ref={ref}
        className="scrollbar-hide flex snap-x snap-mandatory gap-6 overflow-x-auto px-[max(1.5rem,calc((100vw-78rem)/2))] pb-2"
      >
        {SHOTS.map((s) => (
          <figure
            key={s.src}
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

      <div className="container-wide mt-6 flex items-center gap-2.5">
        <CarouselButton dir={-1} onClick={() => scroll(-1)} label="Previous screenshot" />
        <CarouselButton dir={1} onClick={() => scroll(1)} label="Next screenshot" />
        <span className="ml-2 text-[12px] text-ink-subtle">
          Real captures of the running app. Seeded demo data carries the DEMO banner.
        </span>
      </div>
    </div>
  );
}

function CarouselButton({
  dir,
  onClick,
  label,
}: {
  dir: 1 | -1;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-line-strong text-ink-muted transition-colors hover:bg-ink/[0.06] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
    >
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
    </button>
  );
}
