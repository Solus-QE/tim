# tim — Stress Lab (Phase 5a)

Last updated: 2026-05-29.

> Behavioral simulation of how a trader's *verified* strategy would behave
> under market regimes they haven't traded through. **Read-only over the hash
> chain** — it extracts a "StrategyDNA" from the chain and never writes to it.
> Deterministic, LLM-free; results are content-keyed and cached. To add a
> regime, use the **add-stress-regime** skill.

## What it is

A single-path deterministic behavioral simulation (Stress Lab v2). For each
regime the engine runs **one** path through a behavior policy derived from the
trader's chain, day by day, and emits a single equity curve plus a list of
decision events. This is inverted from the original v1 Monte Carlo (the fan
chart and P10/P90 aggregates are gone).

**Why v1 was wrong** (don't regress to it): v1 applied per-trade
`avg_win`/`avg_loss` as a per-*day* boost (compounding alpha absurdly over 252
days) and did no regime conditioning, so trader edge dominated regime drift
and *every* regime — even 2008 — printed positive returns. v2 fixes both:
edge is regime-conditioned and decays under stress, and costs/slippage are
charged per fill.

## Pipeline (engine)

```
chain (trades) ──derive_dna──► StrategyDNA ──from_dna──► BehaviorPolicy
                                                              │
                              MarketPath (regime) ──simulate──► StressResult ──► cached row
```

| Stage | File | Entry point | Notes |
|---|---|---|---|
| DNA | `engine/stress/dna.py` | `derive_dna(trades, slug, chain_root)` | Observable behavior only — instrument mix, sizing model (CV-bucketed), hold periods, win/loss skew, activity. JSONB-stored. `SCHEMA_VERSION="tim-dna/v1"`. |
| Policy | `engine/stress/policy.py` | `BehaviorPolicy.from_dna()`, `decide_action(policy, state)` | Confidence-based sizing (scales small footprints up so the sim is legible). 6-step decision tree: drawdown-aversion sit-out → vol-spike trim → profit-target exit → vol-adjusted stop → entry → hold. |
| Path | `engine/stress/paths.py` | `list_paths()`, `get_path(id)` | The regime library (below). Each a `MarketPath` single daily-return series. |
| Sim | `engine/stress/simulator.py` | `simulate(dna, path)` → `StressResult` | Per-fill slippage (10 bps × vol), regime-conditioned alpha decay, emits `StressEvent`s per decision. |
| Personas | `engine/stress/personas.py` | — | Investor Persona Lens (below). A *view* over a `StressResult`, not a re-sim. |

### Calibration constants (load-bearing — see add-stress-regime skill)

In `simulator.py`: `SIM_START_EQUITY=100_000`, `TRANSACTION_COST_BPS=0.001`,
`ALPHA_DECAY_THRESHOLD_VOL=0.018`, `ALPHA_DECAY_THRESHOLD_DOWN=-0.025`. The
drawdown-aversion threshold in `policy.py` is anchored so it actually fires
(~4–5% DD for a high-aversion policy). Changing any of these re-baselines
every regime.

## Regime library

Six deterministic paths in `paths.py` (`_REGISTRY`, in UI order). Historical
ones are *calibrated stylizations* (no literal SPY data shipped) with the
statistical target documented in each factory's docstring, and shocks pinned
at the real event days.

| `regime_id` | Flavor | Anchor |
|---|---|---|
| `gfc-2008` | historical-calibrated | Lehman + Oct 2008 cluster |
| `covid-2020` | historical-calibrated | Feb–Aug 2020, -12% Mar 16 |
| `black-monday-1987` | shock | -20.4% gap on Oct 19 |
| `bull-1995-99` | synthetic | trending bull, low vol |
| `sideways-2015` | synthetic | choppy, zero drift |
| `vol-spike` | synthetic | calm half → 3× vol jump |

### Calibration smell-test (Vega Edge demo trader)

If a change makes a crisis regime print positive, something is broken. Known
good shape:

| Regime | Return | Max DD | Notes |
|---|---|---|---|
| 2008 GFC | -8.1% | 8.1% | stopped out early, sat out the rest |
| COVID 2020 | -11.5% | 12.3% | caught the crash, missed the V |
| 1987 Black Monday | +21.0% | 8.3% | survived by sitting out the gap |
| Bull 1995-99 | +26.0% | 2.7% | long-only friendly |
| Sideways 2015 | -5.5% | 7.4% | chop wore it down |
| Vol-spike | +18.0% | 8.5% | caught calm half, sat out spike |

## Route surface (`engine/routes/stress.py`)

| Endpoint | Rate limit | Purpose |
|---|---|---|
| `GET /stress/regimes` | — | List the library. |
| `POST /stress/run` | `stress:run` 30/min | One regime; bundles the trader's actual recorded curve for overlay + the persona panel (free, on cached results). |
| `POST /stress/compare` | `stress:compare` 15/min | Many regimes in one call; derives DNA once, loops via the shared helper. Capped at 32 ids; unknown ids dropped (not 400); omitted ⇒ full library. |
| `POST /stress/interview` | `stress:interview` 60/min | Ask the policy how it would react to a hypothetical day (MiroFish-style interview, deterministic). |

Shared helpers: `_resolve_dna_row` + `_get_or_run_report` (cache-hit or
simulate-and-persist in the same transaction) back **both** `/run` and
`/compare`, so they can't drift. `_ensure_regimes_seeded` seeds the `Regime`
table from the registry.

## Cache

Reports are content-keyed `(traderId, regimeId, chainRootAtRun)` in
`stress_reports`. First cold run ~600ms; subsequent reads ~10ms. When the
chain extends, `chain_root` changes and a new report is generated; the old
one stays queryable by `report_id`. The web layer is honest about staleness
("n new trades since this was generated").

## Investor Persona Lens

`engine/stress/personas.py`. Four deterministic archetypes — Capital
Preserver, Growth Seeker, Risk-Parity Allocator, Regime Skeptic — read the
same cached `StressResult` and emit a `PersonaVerdict` (invest / consider /
hold / caution / fade, plus a 0–100 score and a deterministic rationale). The
panel returns a `consensus` string honest about disagreement (a 2-2 split is
"split — your own risk tolerance is the tiebreaker", never a recommendation)
and a `diversity` score (0 unanimous → 100 maximally spread). Computed inside
`/stress/run` on the cached `results_json` — zero added compute. Tested in
`apps/engine/tests/test_personas.py`.

## Web surfaces

- `/t/[slug]/stress` — single-regime: picker with flavor badges, narrative,
  two-panel SVG (`stress-chart.tsx`: policy curve + trader's actual record +
  event dots, plus a drawdown panel), persona panel, policy-thresholds grid,
  and an **investor-allocation overlay** (`investor-overlay.tsx`) that scales
  the curve to the viewer's dollars — pure linear, client-side (mirroring is
  exactly proportional per `mirror/replay.py`).
- `/t/[slug]/stress/compare` — every regime overlaid on one *scenario
  progress* (0–100%) axis (`stress-compare-chart.tsx`) + a ranked matrix
  linking back to each deep single-regime view.

## MiroFish lineage

The transferable idea is the *frame*: agent-as-decision-policy, not as a
probability density. We adopted the frame but kept the implementation
deterministic and LLM-free — finance needs auditability and a content-keyed
cache more than per-query LLM reasoning. `/stress/interview` borrows the
interview-an-agent pattern with the same constraint.

## Backlog (Phase 5b — do not start without a trigger)

- Literal historical replay of named events (vs today's calibrated synthesis).
- Adversarial agents (front-running, liquidity withdrawal at exit time).
- Custom regime builder (user-specified mu/sigma/shocks stored as a `Regime`
  row; the `curated` flag already exists for this).
- Optional LLM-driven policy for strategies that need qualitative reasoning
  (premium tier; cached aggressively).
