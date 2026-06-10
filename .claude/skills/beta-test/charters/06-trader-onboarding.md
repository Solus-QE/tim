# Charter 06: Trader onboarding (paper-first, draft status)

Area id: `trader-onboarding`
Depends on: preflight only. Charter 09 (admin) inspects the trader this
charter creates — in a full sweep, run this before admin.

## Purpose

A trader signs up and onboards. As of 2026-06 the flow is PAPER-FIRST: the
onboarding form deliberately takes no Alpaca credentials ("No Alpaca setup
is needed here"); submitting creates a draft profile plus a paper desk
immediately. Broker import / verification comes later. The invariants that
must hold regardless: no option anywhere to paste trades or upload a CSV
(the verification thesis forbids user-supplied trade lists), the new
trader is NOT discoverable on the marketplace, and /verify/<slug> works
immediately.

Status flow (fixed 2026-06-10): profiles land in `draft`; the trader
dashboard offers a "Submit for verification" button (draft or rejected ->
`pending_verification`), which puts the trader in the admin PENDING
queue. This charter submits the trader so charter 09 can approve it.

## Prerequisites

- Creates `beta-trader-1@test.local` / `BetaTest!trader-2026` (trader role).
- `ALPACA_BACKEND=mock` (the dev default in `.env`).

## Steps

1. Register and sign in as `beta-trader-1@test.local` with role TRADER.
   Expect: signed in; dashboard points a profile-less trader to onboarding.
2. Navigate to `/dashboard/trader/onboarding`; take_snapshot.
   Expect: a form with display name, public slug (auto-generated from the
   name), short bio, strategy description, and performance fee. NO Alpaca
   credential fields (paper-first copy explains why). There must be NO
   option to paste trades or upload a CSV — if one exists, file a MAJOR
   finding.
3. Fill: name "BETA TEST Trader One", a one-line strategy description
   prefixed "BETA TEST"; let the slug auto-generate.
4. Submit the onboarding form.
   Expect: success; redirected to the paper desk ("Your paper desk · BETA
   TEST Trader One"); the profile exists in draft state.
5. Note the new trader's slug from the dashboard or profile link.
   Record it in handoff_notes — charter 09 inspects this trader.
6. Navigate to `/marketplace` (still signed in or anonymous).
   Expect: the new BETA TEST trader does NOT appear — discoverability is
   gated on verification. Appearing here is a MAJOR finding.
7. Navigate to `/verify/<new-slug>`.
   Expect: the verification page renders (chain intact, length 0 for a
   fresh trader). A not-found here is a finding.
8. Re-open `/dashboard` as the trader.
   Expect: DRAFT badge, copy explaining investors discover you only after
   admin verification, and a "Submit for verification" button on the
   trader profile card; no error boundaries.
9. Click "Submit for verification".
   Expect: the card flips to PENDING_VERIFICATION with copy saying an
   admin will review; the submit button is gone. Record in handoff_notes
   that the trader is now pending (charter 09 approves it).
10. Sign out.

## Record

- Screenshots after steps 2, 4 (or 5 if no preview), 7
  (`trader-onboarding-2.png` etc.).
- Console messages after steps 5 and 8.
- The created trader slug (charter 09 needs it).
- Any 4xx/5xx from `/api/trader/onboard` or `/api/trader/alpaca-preview`.

## Known gotchas

- The mock Alpaca backend is deterministic PER ACCOUNT (keyed off the
  credentials), so different placeholder keys give different synthetic
  accounts — that is by design.
- The submit path re-fetches from Alpaca server-side; it does not trust
  anything previewed client-side. A brief pause on submit is normal.
- If `ALPACA_BACKEND` is set to `paper` locally without valid keys, the
  preview will fail for environment reasons — check `.env` before filing.
