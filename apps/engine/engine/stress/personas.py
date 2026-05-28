"""Investor Persona Lens — multi-agent verdicts on a single stress result.

MiroFish's contribution to the multi-agent simulation idea is that *many
agents looking at the same world produce different opinions, and the
distribution of those opinions is itself signal.* The standalone trader
policy in `simulator.py` already adopts the agent-as-decision-maker frame.
This module extends it: we let several **investor** agents — each with a
different risk tolerance profile — interpret the same `StressResult` and
report their verdict.

Why this matters in our domain
==============================
A single "this trader returned +X% with Y drawdown" number tells the
viewer nothing about whether *they* should care. Different investors
weight return, drawdown, recovery, and exposure-frequency very
differently. Pre-license, our most valuable disclosure surface is one
that helps the user reason about their own tolerance, not one that
recommends an action. The personas explicitly do **not** recommend
allocation; they describe how a profile-archetype would read the same
numbers. The investor still decides.

Innovation over MiroFish
========================
- Deterministic (rules-based, no LLM) so verdicts are reproducible and
  the chain-keyed cache stays sound.
- Financial domain — investor archetypes calibrated to real risk-
  appetite spectra, not social-media profile generation.
- Multi-archetype consensus is rendered as **diversity**, not majority
  voting; the user sees the spread directly.
- Integrates cleanly with the existing StressResult; no separate
  pipeline, no new tables. The personas are a *view* over the cached
  report, not a re-simulation.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Literal

Verdict = Literal["invest", "consider", "hold", "caution", "fade"]


@dataclass(frozen=True, slots=True)
class PersonaVerdict:
    """A single archetype's reading of the stress result."""

    persona_id: str
    persona_name: str
    short_label: str  # 1-3 word label suitable for a chip
    verdict: Verdict
    # 0-100 confidence-weighted score. The persona that says "fade" with
    # score=92 is very sure; the one that says "consider" with score=51
    # is on the fence. Score is *per-persona*, not comparable across
    # personas (each archetype calibrates differently).
    score: int
    # 1-2 sentence rationale composed deterministically from the report.
    reason: str

    def to_dict(self) -> dict[str, Any]:
        return {
            "persona_id": self.persona_id,
            "persona_name": self.persona_name,
            "short_label": self.short_label,
            "verdict": self.verdict,
            "score": self.score,
            "reason": self.reason,
        }


@dataclass(frozen=True, slots=True)
class PersonaPanel:
    """The full multi-archetype verdict for a stress result."""

    verdicts: list[PersonaVerdict]
    # Plain-English consensus summary. Describes the *spread* of opinions
    # honestly — does not pretend a 2-2 split is a recommendation.
    consensus: str
    # Diversity score: 0 when every persona agrees, 100 when verdicts
    # are maximally spread. Used by the UI to surface "the panel is
    # split" rather than "the panel says X."
    diversity: int

    def to_dict(self) -> dict[str, Any]:
        return {
            "verdicts": [v.to_dict() for v in self.verdicts],
            "consensus": self.consensus,
            "diversity": self.diversity,
        }


# ---------------------------------------------------------------------------
# Persona implementations.
#
# Each persona is a pure function: `evaluate(stress_result_dict) -> PersonaVerdict`.
# Inputs are read from the existing `StressResult.to_dict()` shape so we
# can run the panel against a cached report with zero re-simulation cost.
# ---------------------------------------------------------------------------


def _verdict_from_score(score: int, *, tolerant: bool = False) -> Verdict:
    """Map a 0-100 score onto the 5-level verdict ladder.

    `tolerant=True` shifts the bands to be more positive — used by the
    aggressive archetype so 'consider' lands at lower thresholds.
    """
    if tolerant:
        if score >= 70:
            return "invest"
        if score >= 50:
            return "consider"
        if score >= 35:
            return "hold"
        if score >= 20:
            return "caution"
        return "fade"
    if score >= 80:
        return "invest"
    if score >= 60:
        return "consider"
    if score >= 40:
        return "hold"
    if score >= 20:
        return "caution"
    return "fade"


def _evaluate_capital_preserver(result: dict[str, Any]) -> PersonaVerdict:
    """The Capital Preserver weights drawdown above everything.

    A retiree archetype: would rather earn 0 than risk -20%. Calibrated
    to penalise any DD beyond ~10% sharply and to ignore upside above a
    moderate return ceiling.
    """
    max_dd = float(result.get("max_drawdown", 0.0))
    total_return = float(result.get("total_return", 0.0))
    recovery = result.get("recovery_days")
    days_in_dd = int(result.get("days_in_drawdown", 0))
    days = max(1, int(result.get("days", 1)))

    # DD penalty: each 1% of max DD beyond 5% costs 5 points.
    dd_penalty = max(0.0, (max_dd - 0.05)) * 100 * 5
    # Time-in-DD penalty: spending more than half the window underwater
    # is its own hazard signal.
    time_penalty = 30 * (days_in_dd / days) if (days_in_dd / days) > 0.5 else 0
    # Modest reward for positive total return, capped — this archetype
    # doesn't celebrate upside, it tolerates it.
    return_reward = max(0.0, min(20.0, total_return * 100))
    # Sharp penalty if the run never recovered.
    no_recovery_penalty = 25 if recovery is None and max_dd > 0.05 else 0

    score = int(max(0, min(100, 60 + return_reward - dd_penalty - time_penalty - no_recovery_penalty)))
    verdict = _verdict_from_score(score)

    dd_phrase = f"{max_dd * 100:.1f}% peak drawdown"
    ret_phrase = f"{total_return * 100:+.1f}% total return"
    rec_phrase = (
        "never recovered in the window"
        if recovery is None and max_dd > 0.005
        else (
            f"recovered after {recovery} days"
            if recovery and recovery > 0
            else "minimal drawdown to recover from"
        )
    )
    reason = (
        f"Drawdown weighs heaviest here: {dd_phrase}, {rec_phrase}. "
        f"Upside of {ret_phrase} doesn't offset the capital-at-risk reading."
    )

    return PersonaVerdict(
        persona_id="capital-preserver",
        persona_name="The Capital Preserver",
        short_label="Preservation",
        verdict=verdict,
        score=score,
        reason=reason,
    )


def _evaluate_growth_seeker(result: dict[str, Any]) -> PersonaVerdict:
    """The Growth Seeker prizes total return and tolerates volatility.

    A long-horizon equity archetype: a 30% DD is the cost of doing
    business if total return clears a meaningful threshold.
    """
    total_return = float(result.get("total_return", 0.0))
    max_dd = float(result.get("max_drawdown", 0.0))
    entries = int(result.get("entry_count", 0))
    sit_out = int(result.get("sit_out_days", 0))
    days = max(1, int(result.get("days", 1)))

    # Reward total return aggressively.
    return_reward = total_return * 100 * 2
    # Mild DD penalty — only kicks in beyond 30%.
    dd_penalty = max(0.0, (max_dd - 0.30)) * 100 * 2
    # The Growth Seeker dislikes idle capital: penalize a policy that
    # sat out the bulk of the window even if the result was OK.
    idle_ratio = sit_out / days
    idle_penalty = 30 * idle_ratio if idle_ratio > 0.4 else 0
    # And rewards activity — a policy that *participates* feels growth-y.
    activity_bonus = 10 if entries >= 3 else 0

    score = int(max(0, min(100, 45 + return_reward - dd_penalty - idle_penalty + activity_bonus)))
    verdict = _verdict_from_score(score, tolerant=True)

    activity_phrase = (
        f"the policy sat out {sit_out} of {days} days"
        if idle_ratio > 0.4
        else f"the policy stayed engaged with {entries} entries"
    )
    reason = (
        f"Total return of {total_return * 100:+.1f}% drives the reading; "
        f"the {max_dd * 100:.1f}% drawdown is acceptable cost-of-capture. "
        f"Note: {activity_phrase}."
    )

    return PersonaVerdict(
        persona_id="growth-seeker",
        persona_name="The Growth Seeker",
        short_label="Growth",
        verdict=verdict,
        score=score,
        reason=reason,
    )


def _evaluate_risk_parity(result: dict[str, Any]) -> PersonaVerdict:
    """The Risk-Parity Allocator measures return *per unit of drawdown*.

    Cares about Calmar-style ratios above raw return. A 5% return at
    1% drawdown beats a 20% return at 20% drawdown.
    """
    total_return = float(result.get("total_return", 0.0))
    max_dd = float(result.get("max_drawdown", 0.0))
    recovery = result.get("recovery_days")

    # Calmar-equivalent: return / DD, clamped to handle the DD ≈ 0 case.
    effective_dd = max(0.005, max_dd)
    calmar = total_return / effective_dd

    if calmar < -0.5:
        score = max(0, 10 + int(min(0.0, total_return) * 20))
    elif calmar < 0.0:
        score = 25
    elif calmar < 0.3:
        score = 35
    elif calmar < 0.7:
        score = 55
    elif calmar < 1.2:
        score = 70
    elif calmar < 2.0:
        score = 82
    else:
        score = 90

    # Penalty when no recovery happened — DD that doesn't heal is worse
    # at the same Calmar reading.
    if recovery is None and max_dd > 0.05:
        score = max(0, score - 15)

    verdict = _verdict_from_score(score)

    calmar_phrase = f"return/drawdown ratio of {calmar:+.2f}"
    reason = (
        f"On a risk-adjusted basis the {calmar_phrase} is the read. "
        f"{total_return * 100:+.1f}% return came at {max_dd * 100:.1f}% peak DD; "
        f"weight in proportion to that ratio."
    )

    return PersonaVerdict(
        persona_id="risk-parity",
        persona_name="The Risk-Parity Allocator",
        short_label="Risk-Parity",
        verdict=verdict,
        score=score,
        reason=reason,
    )


def _evaluate_regime_skeptic(result: dict[str, Any]) -> PersonaVerdict:
    """The Regime Skeptic asks whether the policy survived stress, not
    whether it returned anything in particular.

    Survivability matters more than upside. A flat result with no
    drawdown beats a positive result with a deep one, because the next
    regime is unknown.
    """
    max_dd = float(result.get("max_drawdown", 0.0))
    total_return = float(result.get("total_return", 0.0))
    entries = int(result.get("entry_count", 0))
    exits = int(result.get("exit_count", 0))
    days_in_dd = int(result.get("days_in_drawdown", 0))
    days = max(1, int(result.get("days", 1)))

    # Survivability score: starts at 70, loses points for DD, ends at 100 minus
    # drawdown linearly. Reward staying flat in a stressful regime.
    survivability = max(0, 100 - max_dd * 200)
    # Reward decisive risk-off action — many exits relative to entries
    # signals the policy actually acted on stress rather than freezing.
    activity_balance = (
        10 if entries > 0 and exits / max(1, entries) >= 0.8 else 0
    )
    # Penalty for spending most of the window underwater regardless of
    # final return — that's a fragile shape.
    time_under_penalty = 20 * (days_in_dd / days) if (days_in_dd / days) > 0.6 else 0
    # Small reward for any positive return, but capped.
    return_bonus = min(15, max(0, total_return * 30))

    score = int(max(0, min(100, survivability + activity_balance - time_under_penalty + return_bonus - 25)))
    verdict = _verdict_from_score(score)

    exit_phrase = (
        f"the policy exited {exits} times against {entries} entries"
        if entries > 0
        else "the policy never entered a position"
    )
    reason = (
        f"Survivability is the question, not upside. The {max_dd * 100:.1f}% "
        f"max drawdown and {exit_phrase} characterise how the policy "
        f"responds when the regime turns."
    )

    return PersonaVerdict(
        persona_id="regime-skeptic",
        persona_name="The Regime Skeptic",
        short_label="Skeptic",
        verdict=verdict,
        score=score,
        reason=reason,
    )


# Registry — the order here is the order shown in the UI.
_PERSONAS = [
    _evaluate_capital_preserver,
    _evaluate_growth_seeker,
    _evaluate_risk_parity,
    _evaluate_regime_skeptic,
]


def _diversity_score(verdicts: list[PersonaVerdict]) -> int:
    """Spread metric: 0 when every persona returns the same verdict,
    100 when verdicts span the entire ladder.

    Computed as `(distinct_verdicts - 1) / (verdicts_count - 1) * 100`,
    weighted by the ladder-distance between the extremes.
    """
    if len(verdicts) <= 1:
        return 0
    order = ["fade", "caution", "hold", "consider", "invest"]
    indices = [order.index(v.verdict) for v in verdicts]
    spread = max(indices) - min(indices)
    return int(min(100, spread * 25))


def _consensus_summary(verdicts: list[PersonaVerdict]) -> str:
    """Plain-English description of the panel's distribution.

    Honest about a split. We never present a 2-2 panel as a recommendation.
    """
    if not verdicts:
        return "No personas evaluated this report."

    counts = {"invest": 0, "consider": 0, "hold": 0, "caution": 0, "fade": 0}
    for v in verdicts:
        counts[v.verdict] += 1

    favorable = counts["invest"] + counts["consider"]
    negative = counts["caution"] + counts["fade"]
    neutral = counts["hold"]
    total = len(verdicts)

    if favorable == total:
        return (
            f"All {total} archetypes read this trader favourably. The reasons "
            f"differ — capital preservation, growth, risk-adjusted, and "
            f"stress survival each see it positively from their own angle."
        )
    if negative == total:
        return (
            f"All {total} archetypes read this trader unfavourably in this "
            f"regime. Across capital preservation, growth, risk-adjusted, "
            f"and survival lenses, the regime exposes the same weakness."
        )
    if favorable > negative:
        return (
            f"{favorable} of {total} archetypes lean favourable, "
            f"{negative} lean negative, {neutral} hold. Lean-favourable but "
            f"not unanimous — read the individual rationales below."
        )
    if negative > favorable:
        return (
            f"{negative} of {total} archetypes lean negative, "
            f"{favorable} favourable, {neutral} hold. The panel is "
            f"meaningfully concerned in at least two of the four lenses."
        )
    # equal split — the most informative case
    return (
        f"Split panel: {favorable} favourable, {negative} negative, "
        f"{neutral} hold. This regime produces different reads across "
        f"archetypes; your own risk tolerance is the tiebreaker."
    )


def evaluate_panel(stress_result: dict[str, Any]) -> PersonaPanel:
    """Run every persona against a single StressResult dict.

    Pure function. Same input -> same output. Safe to run on a cached
    report row without touching the simulator.

    The expected dict shape is whatever `StressResult.to_dict()` produces.
    Missing fields are tolerated and treated as their neutral defaults.
    """
    verdicts = [fn(stress_result) for fn in _PERSONAS]
    return PersonaPanel(
        verdicts=verdicts,
        consensus=_consensus_summary(verdicts),
        diversity=_diversity_score(verdicts),
    )
