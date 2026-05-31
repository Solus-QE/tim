"""Stress Lab v2 — behavioral agent simulation.

Inverted from the v1 Monte Carlo: each regime is a single deterministic
market path, and the trader is modeled as a rules-based decision agent
(`BehaviorPolicy`) derived from their verified chain. Output is one
equity curve per scenario, annotated with the specific days the policy
made notable decisions.

Design borrowed from MiroFish's agent-as-decision-maker frame (the
simulation entity is an agent with a policy, not a probability density),
but implemented deterministically and without LLM dependencies so the
chain-keyed cache is sound and re-views are free.

The chain is sacrosanct. Stress reads it; it never writes.
"""

from engine.stress.adversary import (
    DEFAULT_ADVERSARY,
    ResilienceResult,
    assess_resilience,
)
from engine.stress.dna import StrategyDNA, derive_dna
from engine.stress.paths import (
    CustomRegimeSpec,
    MarketPath,
    build_custom_path,
    canonical_custom_spec,
    custom_regime_id,
    get_path,
    list_paths,
)
from engine.stress.personas import (
    PersonaPanel,
    PersonaVerdict,
    evaluate_panel,
)
from engine.stress.policy import (
    Action,
    BehaviorPolicy,
    MarketState,
    decide_action,
    derive_trailing_metrics,
)
from engine.stress.simulator import (
    AdversaryProfile,
    StressEvent,
    StressResult,
    simulate,
)

__all__ = [
    "DEFAULT_ADVERSARY",
    "Action",
    "AdversaryProfile",
    "BehaviorPolicy",
    "CustomRegimeSpec",
    "MarketPath",
    "MarketState",
    "PersonaPanel",
    "PersonaVerdict",
    "ResilienceResult",
    "StrategyDNA",
    "StressEvent",
    "StressResult",
    "assess_resilience",
    "build_custom_path",
    "canonical_custom_spec",
    "custom_regime_id",
    "decide_action",
    "derive_dna",
    "derive_trailing_metrics",
    "evaluate_panel",
    "get_path",
    "list_paths",
    "simulate",
]
