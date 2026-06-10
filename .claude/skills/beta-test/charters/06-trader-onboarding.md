# Charter 06: Trader onboarding (Alpaca mock backend)

Area id: `trader-onboarding`
Depends on: preflight only. Charter 09 (admin) depends on the pending trader
this charter creates — in a full sweep, run this before admin.

## Purpose

A trader connects a broker account and onboards. Trader onboarding is
Alpaca-ONLY (no CSV paste, no self-reported trades) and the local
`ALPACA_BACKEND=mock` backend serves deterministic data with any
credentials, so the whole flow works offline. New traders must land in
`pending_verification`: verifiable immediately, discoverable only after
admin approval.

## Prerequisites

- Creates `beta-trader-1@test.local` / `BetaTest!trader-2026` (trader role).
- `ALPACA_BACKEND=mock` (the dev default in `.env`).

## Steps

1. Register and sign in as `beta-trader-1@test.local` with role TRADER.
   Expect: signed in; dashboard points a profile-less trader to onboarding.
2. Navigate to `/dashboard/trader/onboarding`; take_snapshot.
   Expect: a form asking for display name, bio/strategy description, and
   Alpaca API credentials (key id + secret). There must be NO option to
   paste trades or upload a CSV — if one exists, file a MAJOR finding (the
   verification thesis forbids user-supplied trade lists).
3. Fill: name "BETA TEST Trader One", a one-line strategy description
   prefixed "BETA TEST", and placeholder Alpaca credentials (the mock
   backend accepts any non-empty strings, e.g. key `BETATESTKEY1`, secret
   `BETATESTSECRET1`).
4. If the form offers a preview step (Alpaca import preview), trigger it.
   Expect: a deterministic account preview (positions/trades pulled from
   the mock backend) renders; same credentials re-previewed give the same
   data.
5. Submit the onboarding form.
   Expect: success; the new trader profile exists with status
   pending_verification, clearly communicated in the UI (e.g. "pending
   review" state on the dashboard).
6. Note the new trader's slug from the dashboard or profile link.
   Record it in the findings detail — charter 09 approves this trader.
7. Navigate to `/marketplace` (still signed in or anonymous).
   Expect: the new BETA TEST trader does NOT appear — discoverability is
   gated on admin approval. Appearing here pre-approval is a MAJOR finding.
8. Navigate to `/verify/<new-slug>`.
   Expect: the chain IS verifiable already (verification is never gated,
   only discoverability). Record what renders; a not-found here is a
   finding worth filing, with the nuance that the intended behavior is
   "verifiable immediately".
9. Re-open `/dashboard` as the trader.
   Expect: pending state visible; no error boundaries.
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
