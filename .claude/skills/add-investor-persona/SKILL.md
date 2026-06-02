---
name: add-investor-persona
description: >-
  Use when adding or changing an Investor Persona archetype in the Stress Lab
  (apps/engine/engine/stress/personas.py) — a deterministic lens that reads a
  shared StressResult and emits a verdict, surfaced as the persona panel on
  /t/[slug]/stress. Sibling to add-stress-regime but for personas, not regimes.
  Covers the pure-function contract, the verdict ladder + diversity/consensus,
  the determinism and tolerate-missing-fields rules, and the hard "the spread
  is the headline, never a recommendation / no investor matching" guardrail.
---

# Adding an Investor Persona

A persona is one archetype's **reading** of a single `StressResult` — Capital
Preserver, Growth Seeker, Risk-Parity Allocator, Regime Skeptic today. The panel
is MiroFish-adjacent: several agents read the same world state and the *spread*
of their opinions is the signal. Background and the design rationale are in
`docs/stress-lab.md` and the module docstring; this is the procedure.

Personas are a **view over a cached report**, not a re-simulation: no new tables,
no LLM, no re-run. They read the `StressResult.to_dict()` shape and the panel is
stored into `stress_reports.results_json["personas"]` by `routes/stress.py`
(`/run`, `/compare`, `/custom`), which lazily upgrades older rows that predate
the panel.

## Where they live

`apps/engine/engine/stress/personas.py`. Each persona is a pure function
`evaluate(result: dict[str, Any]) -> PersonaVerdict`, registered in the
`_PERSONAS` list (registry order = UI order). `evaluate_panel()` runs them all
and builds the `PersonaPanel` (verdicts + `consensus` + `diversity`). Exported
through `stress/__init__.py` (`evaluate_panel`, `PersonaPanel`,
`PersonaVerdict`).

## Steps

1. **Write `_evaluate_<name>(result) -> PersonaVerdict`.** Pure function. Read
   fields off the dict with `.get(key, default)` — `total_return`, `max_drawdown`,
   `recovery_days`, `days_in_drawdown`, `entry_count`, `exit_count`,
   `sit_out_days`, `days`. **Tolerate every missing key** (treat as a neutral
   default); a cached or partial report must never raise.
2. **Compute a 0-100 score from one clearly-stated thesis.** Document what this
   archetype weights and ignores, the way the existing four do (drawdown-above-
   all; return-aggressive; Calmar/return-per-drawdown; survivability). Clamp to
   `[0, 100]`.
3. **Map score → verdict via `_verdict_from_score(score, tolerant=...)`.** The
   ladder is `fade < caution < hold < consider < invest`. Pass `tolerant=True`
   for a risk-on archetype (shifts the bands more positive, as Growth Seeker
   does); leave default otherwise.
4. **Compose a deterministic 1-2 sentence `reason`** from the numbers (f-strings
   over the metrics, like the existing personas). No randomness, no time, no IO.
5. **Return `PersonaVerdict`** with a stable kebab `persona_id`, `persona_name`,
   a 1-3 word `short_label` (chip), `verdict`, `score`, `reason`. **Never change
   an existing `persona_id`** — it is surfaced and may be referenced downstream.
6. **Register** by appending the function to `_PERSONAS`.

## Rules / invariants

- **Determinism is non-negotiable.** The stress cache is keyed by
  `(trader, regime, chain_root)` and the panel rides that cache. Same input must
  produce identical verdicts forever. No `random`, no `datetime.now`, no IO.
- **Score is per-persona, not cross-comparable.** Each archetype calibrates its
  own band; a 70 from one is not a 70 from another. Keep it that way and don't
  introduce a global ranking.
- **Describe, never recommend.** A persona says how *that profile* would read the
  numbers; the investor decides. Keep `_consensus_summary` honest about a split —
  a 2-2 panel is presented as "your risk tolerance is the tiebreaker," never as a
  recommendation. The spread itself is the headline.
- **Regulatory third-rail.** The panel is a multi-agent *reading*, not a
  matchmaker. Do **not** wire personas into auto-selecting traders for investors
  (CLAUDE.md / roadmap Phase 5 "Why this isn't applied to investor matching").
  If asked, push back and surface the constraint.
- **If you add or remove a persona, recheck the aggregation.**
  `_diversity_score` divides by spread across the ladder and `_consensus_summary`
  counts favourable/negative/neutral with "all N archetypes" wording — both must
  still read correctly with the new count.
- **Don't touch the simulator/policy constants** in `simulator.py` / `policy.py`
  to make a persona land — those re-baseline every regime (see
  **add-stress-regime**). A persona only reads the result; it never changes how
  the result is produced.

## Tests + verification

- Extend `apps/engine/tests/test_personas.py`. Pin: determinism (same input →
  identical `to_dict()`), the right **direction** of disagreement (your archetype
  vs another on a mixed high-return/high-DD run — if they never split, the panel
  adds no signal), missing-field tolerance (`evaluate_panel({})` must not raise),
  and that the panel still emits exactly one verdict per registered persona.
- `pnpm test` (engine pytest) must stay green.
- Live-verify the panel on `/t/<demo-slug>/stress`. Bring web + engine up
  correctly first — the `:8765` vs `:8000` port trap renders "Simulation failed"
  instead of the panel; see the **verify-engine-page** skill.
