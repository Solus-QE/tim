---
name: add-stress-regime
description: >-
  Use when adding a new market regime / scenario to the Stress Lab (a new
  bear market, tail shock, or synthetic condition that traders' strategies
  get simulated against). Covers where regimes are defined
  (apps/engine/engine/stress/paths.py), the MarketPath contract, the
  deterministic-seed and calibration rules, the smell-test that must hold,
  and the cache + test implications.
---

# Adding a Stress Lab regime

Full pipeline and calibration table are in `docs/stress-lab.md`. This is the
procedure for adding one regime.

## Where regimes live

`apps/engine/engine/stress/paths.py`. Each regime is a factory function
returning a `MarketPath` (one deterministic daily-return series), registered
in the `_REGISTRY` list. `list_paths()` and `get_path(regime_id)` read it.

A `MarketPath` is:
- `regime_id` — stable kebab key (e.g. `"gfc-2008"`). The cache and URLs key
  on it; **never change an existing one.**
- `name`, `description`
- `flavor`: `"historical-calibrated"` | `"synthetic"` | `"shock"`
- `annotations`: `list[(day_index, label)]`, surfaced as event markers
- `daily_returns`: `list[float]`

## Steps

1. **Write a factory** next to the others. Build the series from the
   deterministic helpers: `_gbm_path(seed, days, mu, sigma)` and
   `_inject_shocks(path, [(day, magnitude), ...])`. Use a **fixed seed**
   (existing ones encode a date, e.g. `20080915`). Determinism is
   non-negotiable — the engine cache is keyed `(trader, regime, chain_root)`
   and assumes a regime always yields the same path.
2. **Document the statistical target** in the docstring (target total
   return, peak drawdown, realized vol, key event days) like `_gfc_2008`
   and `_covid_2020`. The path is a calibrated stylization, not literal
   market data — say so.
3. **Pick the flavor honestly:** a named historical event →
   `historical-calibrated`; a single tail gap → `shock`; an abstract
   condition → `synthetic`.
4. **Register it** by appending the factory to `_REGISTRY` (registry order
   is the UI tab order).
5. **Run the smell-test.** A bear/crisis regime MUST produce a *negative*
   total return for a typical long-biased trader. The v1 simulator's bug was
   every regime printing positive returns; if your 2008-style regime comes
   out positive, your calibration is wrong (or you disturbed the alpha-decay
   logic). The known-good calibration table is in `docs/stress-lab.md`.

## Do NOT touch (unless that is the task)

The simulator constants are calibrated and load-bearing — in
`apps/engine/engine/stress/simulator.py`: `ALPHA_DECAY_THRESHOLD_VOL=0.018`,
`ALPHA_DECAY_THRESHOLD_DOWN=-0.025`, `TRANSACTION_COST_BPS=0.001`,
`SIM_START_EQUITY=100_000`; and the policy thresholds in `policy.py`.
Changing any of them re-baselines *every* regime. Adding a regime should not
require editing them.

## Cache + DB

- The `Regime` table is seeded from the registry by `_ensure_regimes_seeded`
  in `apps/engine/engine/routes/stress.py`; a new registry entry seeds on the
  next call.
- A new `regime_id` just means fresh `stress_reports` rows are generated on
  first run; existing reports (other regime_ids) are untouched.

## Tests + verification

- Add a calibration assertion in `apps/engine/tests/` (see the stress tests,
  e.g. `test_stress_compare.py`) pinning your regime's *sign* and rough
  magnitude against the demo trader, so a future change that breaks the
  smell-test fails CI.
- `pnpm test` (engine pytest) must stay green.
- Live-verify at `/t/<demo-slug>/stress` (select the regime) and
  `/t/<demo-slug>/stress/compare`. Bring the engine up correctly first — see
  the **verify-engine-page** skill (the :8765 vs :8000 trap).
