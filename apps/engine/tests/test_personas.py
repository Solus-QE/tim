"""Tests for the Investor Persona Lens.

The personas are a *view* over a StressResult. They must be:

  - Deterministic: same input -> same verdicts. The whole point of the
    cache being keyed by (trader, regime, chain_root) is that everything
    derived from a cached report is also stable.
  - Calibrated: each archetype must disagree with the others in the right
    direction on a regime that hurts one and helps another. If every
    persona agreed all the time, the panel adds no signal.
  - Honest about disagreement: the consensus summary must not pretend
    a split is a recommendation.
"""

from __future__ import annotations

from engine.stress.personas import evaluate_panel


def _result(**overrides: object) -> dict[str, object]:
    """Build a minimal StressResult-shaped dict with all keys defaulted."""
    base = {
        "regime_id": "test",
        "days": 100,
        "total_return": 0.0,
        "max_drawdown": 0.0,
        "days_in_drawdown": 0,
        "recovery_days": 0,
        "sit_out_days": 0,
        "entry_count": 0,
        "exit_count": 0,
    }
    base.update(overrides)
    return base


def test_deterministic() -> None:
    """Same input must produce identical panel output every time."""
    r = _result(total_return=0.15, max_drawdown=0.12, recovery_days=20)
    p1 = evaluate_panel(r).to_dict()
    p2 = evaluate_panel(r).to_dict()
    assert p1 == p2


def test_calm_positive_run_is_favorable() -> None:
    """A +20% run with negligible DD should read favorably across the panel."""
    panel = evaluate_panel(
        _result(
            total_return=0.20,
            max_drawdown=0.04,
            days_in_drawdown=10,
            recovery_days=5,
            entry_count=8,
            exit_count=8,
        )
    )
    favorable = sum(1 for v in panel.verdicts if v.verdict in ("invest", "consider"))
    # At least 3 of 4 archetypes should lean favorable here.
    assert favorable >= 3, [v.verdict for v in panel.verdicts]


def test_catastrophic_run_is_unfavorable() -> None:
    """Negative return with -40% DD that never recovers should fade across the panel."""
    panel = evaluate_panel(
        _result(
            total_return=-0.30,
            max_drawdown=0.40,
            days_in_drawdown=80,
            recovery_days=None,
            entry_count=5,
            exit_count=2,
        )
    )
    negative = sum(1 for v in panel.verdicts if v.verdict in ("fade", "caution"))
    assert negative >= 3, [v.verdict for v in panel.verdicts]


def test_archetypes_disagree_on_mixed_run() -> None:
    """A high-return high-DD run is the classic split: the Growth Seeker
    likes it, the Capital Preserver hates it. If both agree here, our
    calibration is wrong."""
    panel = evaluate_panel(
        _result(
            total_return=0.35,
            max_drawdown=0.28,
            days_in_drawdown=60,
            recovery_days=40,
            entry_count=12,
            exit_count=11,
        )
    )
    growth = next(v for v in panel.verdicts if v.persona_id == "growth-seeker")
    preserver = next(v for v in panel.verdicts if v.persona_id == "capital-preserver")
    # Growth should be at-least-as-positive as Preserver. Strict inequality
    # is what we want, but score comparison is also valid.
    assert growth.score > preserver.score, (
        f"Expected Growth Seeker to score higher than Capital Preserver on "
        f"a high-return high-DD run; got growth={growth.score}, "
        f"preserver={preserver.score}"
    )


def test_diversity_zero_on_unanimous() -> None:
    """When every persona returns the same verdict, diversity is 0."""
    panel = evaluate_panel(
        _result(
            total_return=0.05,
            max_drawdown=0.05,
            days_in_drawdown=15,
            recovery_days=10,
            entry_count=5,
            exit_count=5,
        )
    )
    if len({v.verdict for v in panel.verdicts}) == 1:
        assert panel.diversity == 0


def test_diversity_grows_with_spread() -> None:
    """A run that polarizes the panel must yield a higher diversity score
    than a run where everyone agrees."""
    calm = evaluate_panel(
        _result(total_return=0.08, max_drawdown=0.04, recovery_days=8, entry_count=6, exit_count=6)
    )
    polarized = evaluate_panel(
        _result(
            total_return=0.40,
            max_drawdown=0.30,
            days_in_drawdown=70,
            recovery_days=50,
            entry_count=14,
            exit_count=13,
        )
    )
    assert polarized.diversity >= calm.diversity


def test_consensus_summary_is_present_and_nonempty() -> None:
    """The consensus string must always be set."""
    panel = evaluate_panel(_result(total_return=0.1, max_drawdown=0.05))
    assert panel.consensus
    assert len(panel.consensus) > 20


def test_handles_missing_fields_gracefully() -> None:
    """Missing keys should be tolerated — we never raise on a malformed
    cached report. Worst case, the panel reads it as a neutral run."""
    panel = evaluate_panel({})
    assert len(panel.verdicts) == 4
    for v in panel.verdicts:
        assert 0 <= v.score <= 100


def test_all_personas_emit_a_verdict() -> None:
    """Every registered archetype must produce exactly one verdict."""
    panel = evaluate_panel(_result(total_return=0.1, max_drawdown=0.1))
    ids = sorted(v.persona_id for v in panel.verdicts)
    assert ids == sorted(
        ["capital-preserver", "growth-seeker", "regime-skeptic", "risk-parity"]
    )
