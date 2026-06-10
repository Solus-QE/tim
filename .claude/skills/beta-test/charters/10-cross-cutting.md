# Charter 10: Cross-cutting quality sweep

Area id: `cross-cutting`
Depends on: best run LAST in a full sweep (it inspects state the earlier
charters created), but is fully runnable standalone.

## Purpose

Everything that is nobody's feature and everybody's problem: console
errors, broken links, mobile-width usability, honest labeling of synthetic
data, and theme integrity. This charter judges the whole surface, not one
flow.

## Prerequisites

- Anonymous for most steps; demo traders seeded.
- Warm up first: navigate once through `/`, `/marketplace`,
  `/t/demo-quantflow` before judging anything (dev-mode compiles routes on
  first hit).

## Steps

1. Console sweep: visit `/`, `/marketplace`, `/leaderboard`,
   `/t/demo-quantflow`, `/t/demo-quantflow/stress`, `/contact`,
   `/legal/privacy`, `/sign-in`. After each, `list_console_messages`.
   Expect: zero ERROR-level messages (ignore HMR/devtools/React dev-mode
   info and warnings). Report each unique error with the page it appeared
   on.
2. Link sweep: on `/`, the footer, and the header menus, collect every
   internal link from take_snapshot and visit each unique one.
   Expect: every internal link renders a real page (200, content, no error
   boundary, no default 404 unless it IS a designed not-found).
3. DEMO banner audit: check every surface that shows seeded-trader data —
   marketplace cards, leaderboard rows, `/t/demo-quantflow` (+ stress,
   compare), the mirror dashboard if reachable.
   Expect: a visible DEMO label on ALL of them. A missing DEMO banner on
   synthetic performance data is a CRITICAL finding (honesty is the
   product).
4. Fabricated-proof audit: scan the landing and marketing pages.
   Expect: NO invented client logos, testimonials, or made-up stat cards;
   only honest pre-launch numbers. Any fabricated social proof is a
   CRITICAL finding per the design rules.
5. Responsive: `resize_page` to 390x844 (mobile). Re-check `/`,
   `/marketplace`, `/t/demo-quantflow`, `/contact`, `/sign-in`.
   Expect: usable nav (collapsed menu works), no horizontal scroll, forms
   usable, tables degrade readably. Screenshot each.
6. Resize back to desktop (e.g. 1440x900).
7. Theme: if a light/dark toggle is exposed, flip it and re-check `/` and
   `/t/demo-quantflow`.
   Expect: both themes render coherently (no unreadable text on wrong
   background); P&L numbers stay green/red in both. If no toggle is
   exposed, check `prefers-color-scheme` via emulation if cheap, else mark
   the step blocked.
8. SEO plumbing: fetch `/sitemap.xml` and `/robots.txt`.
   Expect: both return 200 with sensible content; admin/dashboard routes
   are not in the sitemap.
9. 404 behavior: visit `/definitely-not-a-page`.
   Expect: the designed not-found page.
10. Trailing junk: visit `/t/demo-quantflow?utm_source=beta-test`.
    Expect: renders normally; query params do not break the page.

## Record

- Screenshots: each mobile-width page from step 5
  (`cross-cutting-mobile-<page>.png`), plus any visual defect found.
- The full deduplicated console-error list with pages.
- The link-sweep result: total links visited, failures listed.

## Known gotchas

- Dev mode logs React warnings (hydration hints, key warnings ARE worth
  reporting as minor; HMR/devtools chatter is not).
- A slow first compile per route is dev-mode behavior; only report latency
  observed on a second visit.
- Lighthouse-style performance auditing is out of scope here; this charter
  is functional quality only.
