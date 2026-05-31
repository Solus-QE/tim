"""Adversarial resilience — how much edge survives a playbook-aware competitor.

The roadmap's "adversarial agents," implemented as an execution-cost stress
rather than a vulnerability scan. We re-run the SAME behavioral policy over the
SAME market path twice: once normally (baseline) and once against an adversary
that withdraws liquidity on the policy's own fills — worst on forced stop-loss
exits, the most predictable to front-run. The gap between the two equity curves
is what a competitor who knew the playbook could tax away through execution.

Framed deliberately as a *resilience score* — the share of the strategy's edge
that survives — never a vulnerability list. Strategies that trade rarely and
hold long barely notice; strategies whose edge depends on cheap, unopposed,
high-frequency execution lose the most. Deterministic; reuses the simulator's
per-fill cost machinery (see `AdversaryProfile`).
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from engine.stress.dna import StrategyDNA
from engine.stress.paths import MarketPath
from engine.stress.simulator import AdversaryProfile, simulate

# Calibrated "competitor who knows the playbook": +8 bps of adverse selection
# per fill, tripled (24 bps) on forced stop-loss exits. Deliberately moderate —
# the point is to discriminate strategies by execution dependence, not to nuke
# everyone. At this level a trending/patient policy retains ~75-85% of its edge
# while a churny one in a choppy/shock regime retains far less; stronger settings
# collapsed most regimes to 0 (every strategy "fragile" = no signal).
DEFAULT_ADVERSARY = AdversaryProfile(fill_bps=0.0008, stop_penalty=3.0)

# Below this baseline return there's no meaningful edge to tax, so a resilience
# *score* would be noise (a small adversarial drag over a near-zero base). We
# report the drag honestly and mark the score not-applicable instead.
MIN_EDGE_FOR_SCORE = 0.01


@dataclass(frozen=True, slots=True)
class ResilienceResult:
    """Baseline-vs-adversarial comparison for one (trader, regime)."""

    regime_id: str
    regime_name: str
    baseline_return: float
    adversarial_return: float
    cost_drag: float  # baseline_return - adversarial_return (>= 0 in practice)
    resilience_score: int | None  # 0-100 share of edge retained; None when no edge
    baseline_curve: list[float]
    adversarial_curve: list[float]
    fill_count: int
    stop_exit_count: int
    narrative: str

    def to_dict(self) -> dict[str, Any]:
        return {
            "regime_id": self.regime_id,
            "regime_name": self.regime_name,
            "baseline_return": self.baseline_return,
            "adversarial_return": self.adversarial_return,
            "cost_drag": self.cost_drag,
            "resilience_score": self.resilience_score,
            "baseline_curve": self.baseline_curve,
            "adversarial_curve": self.adversarial_curve,
            "fill_count": self.fill_count,
            "stop_exit_count": self.stop_exit_count,
            "narrative": self.narrative,
        }


def _compose_narrative(
    path: MarketPath,
    baseline_return: float,
    adversarial_return: float,
    score: int | None,
    fill_count: int,
    stop_exit_count: int,
) -> str:
    base_pct = f"{baseline_return * 100:+.1f}%"
    adv_pct = f"{adversarial_return * 100:+.1f}%"
    stops_note = (
        f", {stop_exit_count} of them forced stop exits" if stop_exit_count > 0 else ""
    )
    if score is None:
        body = (
            f"In the {path.name} regime the policy makes no meaningful profit to "
            f"begin with ({base_pct}), so there is little edge for a competitor to "
            f"tax. Under a playbook-aware adversary the return moves to {adv_pct} "
            f"across {fill_count} fills{stops_note}."
        )
    else:
        body = (
            f"Against a competitor who knows this playbook, the strategy retains "
            f"{score}% of its edge in the {path.name} regime: a {base_pct} return "
            f"becomes {adv_pct} once the adversary withdraws liquidity on its "
            f"{fill_count} fills{stops_note}. Higher resilience means the edge "
            f"depends less on cheap, unopposed execution."
        )
    disclaimer = (
        " This is a resilience disclosure, not a verdict on the trader — a "
        "deterministic execution-cost stress, not a prediction. Not investment "
        "advice."
    )
    return body + disclaimer


def assess_resilience(
    dna: StrategyDNA,
    path: MarketPath,
    adversary: AdversaryProfile = DEFAULT_ADVERSARY,
) -> ResilienceResult:
    """Run baseline + adversarial sims over the same path and score resilience.

    Deterministic: same (dna, path, adversary) -> same result. Both runs reuse
    `simulate`; the adversary only adds per-fill execution cost, so the
    adversarial equity curve is the baseline minus what a hostile competitor
    extracts.
    """
    base = simulate(dna, path)
    adv = simulate(dna, path, adversary=adversary)

    cost_drag = base.total_return - adv.total_return
    if base.total_return >= MIN_EDGE_FOR_SCORE:
        retained = adv.total_return / base.total_return
        score: int | None = round(max(0.0, min(1.0, retained)) * 100)
    else:
        score = None

    fill_count = base.entry_count + base.exit_count
    stop_exit_count = sum(1 for e in base.events if e.kind == "stop_loss_hit")

    narrative = _compose_narrative(
        path, base.total_return, adv.total_return, score, fill_count, stop_exit_count
    )

    return ResilienceResult(
        regime_id=path.regime_id,
        regime_name=path.name,
        baseline_return=base.total_return,
        adversarial_return=adv.total_return,
        cost_drag=cost_drag,
        resilience_score=score,
        baseline_curve=base.equity_curve,
        adversarial_curve=adv.equity_curve,
        fill_count=fill_count,
        stop_exit_count=stop_exit_count,
        narrative=narrative,
    )
