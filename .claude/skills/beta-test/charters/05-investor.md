# Charter 05: Investor onboarding and express interest

Area id: `investor`
Depends on: preflight only (demo traders seeded). Creates its own account.

## Purpose

The investor demand loop: a new user becomes an investor, expresses
allocation interest in a trader (the platform's pre-license demand signal),
sees it reflected, edits it, and withdraws it.

## Prerequisites

- Creates `beta-investor-1@test.local` / `BetaTest!investor-2026`
  (investor role) via the charter-02 register + devLink mechanic.
- Demo trader `demo-quantflow` seeded.

## Steps

1. Register and sign in as `beta-investor-1@test.local` (investor).
   Expect: signed in, `/dashboard` reachable.
2. Navigate to `/dashboard`; take_snapshot.
   Expect: a signed-in dashboard; if an investor profile is required first,
   a clear pointer to investor onboarding.
3. Go to `/dashboard/investor/onboarding`; fill it out (name
   "BETA TEST Investor One", pick any asset band / focus offered); submit.
   Expect: success; redirected or confirmed; dashboard now shows the
   investor profile state.
4. Navigate to `/t/demo-quantflow` and find the express-interest action
   (e.g. "Express interest" / allocation intent form).
   Expect: a form with a USD amount (note: $10K minimum) and an optional
   notes textarea.
5. Express interest: amount `25000`, notes
   "BETA TEST allocation note from charter 05."; submit.
   Expect: success state; the profile/dashboard reflects an active interest
   (and any aggregate demand indicator on the profile updates or at least
   does not error).
6. Reload the page.
   Expect: the interest persists with the right amount.
7. Edit the interest (change amount to `50000`) if the UI allows editing.
   Expect: updated amount persists after reload. If editing is not offered,
   record as detail, not a bug.
8. Withdraw the interest.
   Expect: a confirm step; after withdrawing, the panel reads as no
   current interest ("You withdrew your earlier interest...") with an
   "Express interest" primary button. Reload the trader profile and
   confirm the withdrawn state persists — a reload showing "Your interest
   is on file" with action buttons is a regression (fixed 2026-06-10).
9. Express interest again with amount `15000` and NO notes (leave it for
   later charters' admin visibility checks; do not withdraw).
   Expect: success.
10. Check `/dashboard` reflects the active interest.
    Expect: visible in whatever section lists intents/subscriptions.
11. Sign out.

## Record

- Screenshots after steps 3, 5, 10 (`investor-3.png`, `investor-5.png`,
  `investor-10.png`).
- Console messages after steps 5 and 8.
- Any 4xx/5xx from `/api/intent*` routes.

## Known gotchas

- Amounts below $10,000 are rejected by validation — that rejection is a
  PASS (test it once if convenient, expect a clear error message).
- Express interest is a demand signal, not a money movement; no payment UI
  should exist anywhere. If you find one, that is a CRITICAL finding (the
  platform is pre-license).
