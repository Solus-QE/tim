# Charter 07: Mirror simulation dashboard

Area id: `mirror`
Depends on: preflight only (demo traders seeded). Reuses
`beta-investor-1@test.local` from charter 05 if it exists; otherwise creates
`beta-mirror-1@test.local` and completes investor onboarding first
(charter 05 steps 1-3).

## Purpose

The Phase 3 centerpiece: the side-by-side mirror dashboard showing what
proportional trade mirroring of a verified trader would have looked like for
the investor's dollars. Engine-backed (replay math), so engine health is a
hard prerequisite.

## Prerequisites

- A signed-in investor account with completed investor onboarding.
- `demo-quantflow` seeded.
- `GET /api/healthz` shows `checks.engine.ok: true` immediately before this
  charter.

## Steps

1. Sign in as the investor; navigate to `/dashboard/mirror`; take_snapshot.
   Expect: a hub page — either a list of mirrorable/subscribed traders or a
   clear empty state pointing at the marketplace. No error boundary.
2. Navigate to `/dashboard/mirror/demo-quantflow`; take_snapshot.
   Expect: the side-by-side mirror view — the trader's performance and the
   scaled investor-side replay, with an allocation amount input or the
   investor's assumed allocation, both curves/tables populated with real
   numbers. NOT a blank panel or error branch.
3. If an allocation amount input exists, change it (e.g. to `25000`).
   Expect: investor-side numbers rescale proportionally (mirroring is
   exactly proportional: double the allocation, double the P&L). Spot-check
   one number for proportionality and record it.
4. Check the trade/fill table (if rendered).
   Expect: investor quantities are the trader quantities scaled by a
   consistent ratio; prices identical; no NaN.
5. Check DEMO labeling.
   Expect: a DEMO banner — the underlying trader is seeded.
6. Reload the page.
   Expect: identical numbers (replay is deterministic).
7. Try the mirror page for a nonexistent slug
   `/dashboard/mirror/this-does-not-exist`.
   Expect: graceful not-found, not a 500.
8. If a Subscribe action is offered on this surface, activate it.
   Expect: a clearly-simulated subscription state (pre-license: no payment,
   no money path); record exactly what it claims to do. Leave it active.
9. Sign out.

## Record

- Screenshots after steps 2 and 3 (`mirror-2.png`, `mirror-3.png`).
- Console messages after step 2.
- The proportionality spot-check from step 3 in the findings detail.
- Any engine-route failures from the network log.

## Known gotchas

- Blank mirror panels = engine connectivity (the :8765 trap). Re-check
  healthz before filing; if engine.ok is false, report blocked.
- The mirror is a HISTORICAL simulation, clearly labeled; copy claiming
  live/real execution would be a CRITICAL regulatory finding.
