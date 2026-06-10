# Charter 03: Marketplace, leaderboard, watchlist

Area id: `marketplace`
Depends on: preflight only (demo traders seeded). Creates its own investor
account for the watchlist steps.

## Purpose

Discovery: an anonymous visitor browses verified traders, compares them on
the leaderboard, then signs up as an investor and bookmarks traders to a
watchlist that persists.

## Prerequisites

- Demo traders seeded (slugs carry the `demo-` prefix, e.g. `demo-quantflow`,
  `demo-vega-edge`; the exact roster can drift as seed personas change, so
  pick the FIRST demo trader visible on /marketplace and use its slug for
  every later step). If the marketplace is empty, preflight should have run
  `pnpm seed:trader`.
- Creates `beta-marketplace-1@test.local` / `BetaTest!marketplace-2026`
  (investor role).

## Steps

1. Navigate to `/marketplace` (anonymous); take_snapshot.
   Expect: trader cards for the demo traders, each with a visible DEMO
   badge/banner, headline stats (return / Sharpe / drawdown style numbers),
   and a verification indicator.
2. Inspect one card's numbers.
   Expect: numeric data renders in the mono style with real values, not
   NaN/undefined/placeholder text.
3. Navigate to `/leaderboard`; take_snapshot.
   Expect: ranked list of the same traders with sortable or clearly ranked
   metrics; DEMO labeling present on seeded rows.
4. Click through the first demo trader card to its profile.
   Expect: profile loads (deep checks are charter 04's job; here just no
   error boundary).
5. As an anonymous user, attempt the watchlist action on a trader (star /
   watch button on card or profile).
   Expect: refused gracefully — redirect to sign-in or a clear sign-in
   prompt, never a silent failure or a 500.
6. Register `beta-marketplace-1@test.local` as investor (Create account ->
   click devLink, see charter 02 mechanics).
   Expect: signed in.
7. WITHOUT completing investor onboarding, open the demo trader profile and
   click watch.
   Expect: routed to `/dashboard/investor/onboarding` (watching requires an
   investor profile; the button's tooltip says so). Being routed to
   `/sign-in` here is a regression (fixed 2026-06-10) and a MAJOR finding.
8. Complete investor onboarding (display name "BETA TEST Marketplace One",
   tick the accredited self-declaration); return to the trader profile and
   click watch again.
   Expect: immediate toggle to "Watching", a request to /api/watchlist, no
   navigation away.
9. Navigate away (e.g. `/leaderboard`) and back to the same trader.
   Expect: watchlist state persisted.
10. Remove it from the watchlist.
    Expect: toggles off and persists after a reload.
11. Check `/dashboard` for the Watchlist section.
    Expect: the section always renders for investors — trader cards (name,
    return, Sharpe, drawdown) while something is starred, or an empty-state
    line pointing at the marketplace after step 10's removal.
12. Sign out.

## Record

- Screenshots after steps 1, 3, 7 (`marketplace-1.png`, `marketplace-3.png`,
  `marketplace-7.png`).
- Console messages after steps 1 and 8.
- Any 4xx/5xx from `/api/watchlist`.

## Known gotchas

- Marketplace intentionally hides traders with status `pending_verification`
  — only verified traders are discoverable. A beta-created trader (charter
  06) NOT appearing here is correct behavior pre-approval.
- Aggregate counts (watchers, demand) may be cached per page load; a stale
  count immediately after toggling is a minor note, not a major bug.
