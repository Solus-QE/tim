# Charter 04: Trader profile, verification, Stress Lab

Area id: `trader-profile`
Depends on: preflight only (demo traders seeded). Anonymous throughout.

## Purpose

The trust core of the product: the public trader profile, the independent
chain re-verification page, and the engine-backed Stress Lab (single regime,
persona lens, multi-regime comparison). These pages are where the
"verifiable track record" thesis either holds or visibly breaks.

## Prerequisites

- Anonymous.
- `demo-quantflow` seeded (any demo trader works; use the same slug
  throughout).
- ENGINE MUST BE HEALTHY: re-check `GET /api/healthz` shows
  `checks.engine.ok: true` immediately before this charter. Every error
  branch in these pages can be caused by a dead engine.

## Steps

1. Navigate to `/t/demo-quantflow`; take_snapshot.
   Expect: trader name/strategy, a DEMO banner (this is seeded data),
   verification badge or chain-status panel, an equity curve chart, headline
   metrics with real numbers.
2. Confirm the verify panel content.
   Expect: chain root hash (hex string) and/or trade count visible, NOT a
   blank panel or error branch.
3. Navigate to `/verify/demo-quantflow`; take_snapshot.
   Expect: independent verification view — trade list or chain table, chain
   root, anchor information; a clear OK/verified state. No "verification
   unavailable" branch.
4. Navigate to `/t/demo-quantflow/stress`; take_snapshot.
   Expect: a regime simulation rendered (equity path under a stress regime),
   the Investor Persona panel with FOUR distinct persona verdicts (Capital
   Preserver, Growth Seeker, Risk-Parity Allocator, Regime Skeptic), and a
   DEMO banner. Specifically must NOT show "Simulation failed".
5. If the page offers a regime selector, switch to a different regime.
   Expect: the simulation updates; numbers change coherently; no error.
6. Check the persona verdicts are not unanimous boilerplate.
   Expect: verdict texts differ across the four personas (the spread is the
   product); record the four verdict labels.
7. Navigate to `/t/demo-quantflow/stress/compare`; take_snapshot.
   Expect: all regimes overlaid on one progress axis plus a ranked matrix
   of regimes. Must NOT show "Comparison unavailable".
8. Reload `/t/demo-quantflow/stress` once.
   Expect: loads fast (cached stress report) and renders identically —
   the simulation is deterministic; same regime should show same numbers.
9. Try a nonexistent trader: `/t/this-trader-does-not-exist`.
   Expect: a proper 404/not-found page, not a 500 or an empty shell.
10. Try `/verify/this-trader-does-not-exist`.
    Expect: graceful not-found handling.

## Record

- Screenshots after steps 1, 3, 4, 7 (`trader-profile-1.png` etc.).
- Console messages after steps 4 and 7.
- The four persona verdict labels (step 6) verbatim in the findings detail.
- Any request to the engine-backed API routes that returned 4xx/5xx.

## Known gotchas

- "Simulation failed" / "Comparison unavailable" / blank verify panel =
  almost always the engine being unreachable (the ENGINE_URL/:8765 port
  trap). Re-check `/api/healthz` BEFORE filing; if engine.ok is false this
  is an environment failure: stop and report the charter as blocked, not as
  product bugs.
- First stress run for a (trader, regime) computes and caches; it can take
  noticeably longer than subsequent loads. Only flag latency if a CACHED
  reload (step 8) is also slow.
