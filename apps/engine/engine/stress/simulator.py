"""Single-path behavioral simulator.

Run a `BehaviorPolicy` over a `MarketPath` day-by-day. Output a single
deterministic equity curve, a drawdown curve, a notional-exposure curve,
and a list of `StressEvent`s — notable decisions and outcomes that the
UI can pin to specific days as annotations.

This replaces the old Monte Carlo aggregator. The inversion is
deliberate: one path, no P10/P90 bands. The point of a stress test is
to see causality — "on day 174 the policy hit its stop and exited, then
sat out the recovery for 12 days" — not to summarize a distribution.

Deterministic: same DNA + same MarketPath → same result. Same input is
hashed by the engine route's cache; once a report is generated for a
given (trader_chain_root, regime_id), every subsequent view is a cheap
DB read.

A plain-English narrative is composed from the events. The narrative is
the artifact the UI emphasizes — humans reason about specific decisions
better than they reason about distributions.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Literal

from engine.stress.dna import StrategyDNA
from engine.stress.paths import MarketPath
from engine.stress.policy import (
    Action,
    BehaviorPolicy,
    MarketState,
    decide_action,
    derive_trailing_metrics,
)

SIM_START_EQUITY = 100_000.0
# Round-trip transaction cost (entries + exits) as a fraction of notional.
# 10 bps per fill is generous-but-defensible for retail equities through Alpaca;
# in stress regimes spreads widen, so the simulator scales this up with vol.
TRANSACTION_COST_BPS = 0.001
# In stress regimes, the trader's calibrated edge (per_day_alpha) does not
# transfer cleanly. Strategies are calibrated on the regime they trained in;
# bear markets and vol spikes degrade or invert the edge. This is one of the
# core insights of real stress testing — "your edge survives the regime" is
# the strongest claim a trader can fail to make.
ALPHA_DECAY_THRESHOLD_VOL = 0.018  # ~1.8% daily realized vol = stress
ALPHA_DECAY_THRESHOLD_DOWN = -0.025  # 10-day trailing return below this = stress

EventKind = Literal[
    "entry",
    "trim",
    "exit",
    "sit_out_start",
    "sit_out_end",
    "peak_equity",
    "trough_equity",
    "stop_loss_hit",
    "vol_regime_change",
    "annotation",  # surfaced from MarketPath.annotations
]


@dataclass(frozen=True, slots=True)
class StressEvent:
    """One decision or outcome to annotate in the equity curve."""

    day: int
    kind: EventKind
    reason: str
    equity_after: float
    notional_after: float

    def to_dict(self) -> dict[str, Any]:
        return {
            "day": self.day,
            "kind": self.kind,
            "reason": self.reason,
            "equity_after": self.equity_after,
            "notional_after": self.notional_after,
        }


@dataclass(frozen=True, slots=True)
class StressResult:
    """The full simulation output. Compact enough to JSONB-store."""

    regime_id: str
    days: int
    equity_curve: list[float]  # length = days + 1 (includes day 0)
    drawdown_curve: list[float]  # length = days + 1
    notional_curve: list[float]  # length = days + 1
    events: list[StressEvent]
    total_return: float
    max_drawdown: float
    days_in_drawdown: int  # how many days spent below peak
    recovery_days: int | None  # peak → recover; None if never recovers
    sit_out_days: int
    entry_count: int
    exit_count: int
    policy_summary: dict[str, float]
    path_summary: dict[str, str]
    narrative: str

    def to_dict(self) -> dict[str, Any]:
        return {
            "regime_id": self.regime_id,
            "days": self.days,
            "equity_curve": self.equity_curve,
            "drawdown_curve": self.drawdown_curve,
            "notional_curve": self.notional_curve,
            "events": [e.to_dict() for e in self.events],
            "total_return": self.total_return,
            "max_drawdown": self.max_drawdown,
            "days_in_drawdown": self.days_in_drawdown,
            "recovery_days": self.recovery_days,
            "sit_out_days": self.sit_out_days,
            "entry_count": self.entry_count,
            "exit_count": self.exit_count,
            "policy_summary": self.policy_summary,
            "path_summary": self.path_summary,
            "narrative": self.narrative,
        }


@dataclass(frozen=True, slots=True)
class AdversaryProfile:
    """An execution-cost adversary: a competitor who knows the policy's playbook
    and withdraws liquidity on its fills — worst on forced (stop-loss) exits,
    the most predictable. Modeled purely as extra per-fill cost (a fraction of
    traded notional), so it only touches the simulator's existing slippage path
    and stays deterministic. `simulate(adversary=None)` is a no-op (the default),
    so baseline runs are byte-identical to before this existed."""

    fill_bps: float  # extra cost per fill as a fraction of notional (0.0015 = 15 bps)
    stop_penalty: float = 3.0  # multiplier on forced stop-loss exits


def _max_drawdown_and_recovery(curve: list[float]) -> tuple[float, int | None]:
    """Compute peak-to-trough max DD and days to recover from worst trough.

    Recovery is "days from the worst trough back to the prior peak."
    Returns (max_dd_as_positive_fraction, recovery_days_or_None).
    """
    if not curve:
        return 0.0, None
    peak = curve[0]
    max_dd = 0.0
    worst_trough_idx = 0
    for i, v in enumerate(curve):
        peak = max(peak, v)
        if peak > 0:
            dd = (peak - v) / peak
            if dd > max_dd:
                max_dd = dd
                worst_trough_idx = i

    if max_dd == 0:
        return 0.0, 0

    # Recovery: find the prior peak going back from worst trough, then
    # walk forward to where equity hits that level again.
    prior_peak = max(curve[: worst_trough_idx + 1])
    for j in range(worst_trough_idx, len(curve)):
        if curve[j] >= prior_peak:
            return max_dd, j - worst_trough_idx
    return max_dd, None


def _compose_narrative(
    dna: StrategyDNA,
    policy: BehaviorPolicy,
    path: MarketPath,
    result_data: dict[str, Any],
) -> str:
    """Plain-English summary built deterministically from the events.

    No LLM. The narrative is a templated summary of the statistical
    outcome plus the most notable decision events. Cheap to recompute
    on every cache hit (we still cache because composition is cheap but
    not free).
    """
    total_return = result_data["total_return"]
    max_dd = result_data["max_drawdown"]
    recovery = result_data["recovery_days"]
    sit_out = result_data["sit_out_days"]
    entries = result_data["entry_count"]
    exits = result_data["exit_count"]

    ret_str = f"{total_return * 100:+.1f}%"
    dd_str = f"{max_dd * 100:.1f}%"
    rec_str = (
        f"{recovery} days to recover from the worst trough"
        if recovery is not None and recovery > 0
        else (
            "the policy never returned to its prior peak in this window"
            if recovery is None
            else "no meaningful drawdown"
        )
    )

    flavor_descriptor = {
        "historical-calibrated": "historical-calibrated",
        "synthetic": "synthetic",
        "shock": "tail-event",
    }.get(path.flavor, path.flavor)

    body = (
        f"Run against the {path.name} ({flavor_descriptor} regime over {path.days} trading days). "
        f"The behavior policy derived from this trader's chain produced a {ret_str} total return "
        f"with a {dd_str} peak drawdown; {rec_str}. "
        f"The policy entered {entries} times, exited {exits} times, "
        f"and sat out {sit_out} days under drawdown / vol thresholds."
    )

    policy_note = (
        f" Policy thresholds: {policy.profit_target_pct * 100:.1f}% profit target, "
        f"-{policy.stop_loss_pct * 100:.1f}% stop loss, "
        f"{policy.base_notional_pct * 100:.0f}% of equity per position, "
        f"active on ~{policy.activity_rate * 100:.0f}% of trading days."
    )

    disclaimer = (
        " This is a single deterministic path — no Monte Carlo aggregation. "
        "It shows what the policy would do in this specific scenario, not "
        "a distribution. It is not investment advice."
    )

    return body + policy_note + disclaimer


def _fill_cost_bps(adversary: AdversaryProfile | None, action: Action) -> float:
    """Per-fill execution cost as a fraction of notional: the base transaction
    cost, plus any adversarial surcharge. A playbook-aware competitor fades the
    policy's fills hardest on forced stop-loss exits (the most predictable to
    front-run). Returns the base cost unchanged when there's no adversary."""
    if adversary is None:
        return TRANSACTION_COST_BPS
    extra = adversary.fill_bps
    if action.kind == "exit" and "stop loss" in action.reason.lower():
        extra *= adversary.stop_penalty
    return TRANSACTION_COST_BPS + extra


def simulate(
    dna: StrategyDNA,
    path: MarketPath,
    policy: BehaviorPolicy | None = None,
    start_equity: float = SIM_START_EQUITY,
    adversary: AdversaryProfile | None = None,
) -> StressResult:
    """Run the policy over the path. Deterministic.

    `policy` may be supplied explicitly (for testing); by default it's
    derived from the DNA. Either way the same (dna, path) yields the
    same `StressResult`.

    `adversary`, when supplied, adds a per-fill execution cost on the policy's
    own trades (see `AdversaryProfile`) — used by the resilience analysis to
    measure how much edge survives a playbook-aware competitor. None (default)
    leaves the run identical to the no-adversary baseline.
    """
    if policy is None:
        policy = BehaviorPolicy.from_dna(dna, sim_start_equity=start_equity)

    days = len(path.daily_returns)
    equity_curve: list[float] = [start_equity]
    drawdown_curve: list[float] = [0.0]
    notional_curve: list[float] = [0.0]
    events: list[StressEvent] = []

    equity = start_equity
    peak_equity = start_equity
    open_notional = 0.0
    days_since_entry = 0
    days_in_dd = 0
    sit_out_days = 0
    entry_count = 0
    exit_count = 0
    currently_sitting = False
    last_vol = 0.01

    # Surface any annotations the path itself flagged (e.g., "Lehman bankruptcy").
    annotation_by_day = {day: label for day, label in path.annotations}

    for day_idx in range(days):
        today_return = path.daily_returns[day_idx]
        realized_vol, trailing_return_10d = derive_trailing_metrics(
            path.daily_returns, day_idx
        )

        # Vol regime shift annotation — surface the first day vol >1.5x baseline.
        if realized_vol > last_vol * 1.5 and last_vol > 0 and day_idx > 10:
            events.append(
                StressEvent(
                    day=day_idx,
                    kind="vol_regime_change",
                    reason=(
                        f"Realized 10-day vol jumped from {last_vol * 100:.2f}% to "
                        f"{realized_vol * 100:.2f}%."
                    ),
                    equity_after=equity,
                    notional_after=open_notional,
                )
            )
        last_vol = realized_vol

        # Regime-conditioned alpha. The trader's calibrated edge degrades
        # under conditions they didn't train on. We taper alpha toward zero
        # (and into negative territory in extreme stress) when realized vol
        # is elevated OR the 10-day trailing return is sharply down. This
        # captures the central truth of stress testing: edge is regime-bound.
        effective_alpha = policy.per_day_alpha
        if realized_vol > ALPHA_DECAY_THRESHOLD_VOL:
            decay = min(1.0, (realized_vol - ALPHA_DECAY_THRESHOLD_VOL) / 0.02)
            effective_alpha = effective_alpha * (1 - decay) - 0.0005 * decay
        if trailing_return_10d < ALPHA_DECAY_THRESHOLD_DOWN:
            decay = min(1.0, abs(trailing_return_10d - ALPHA_DECAY_THRESHOLD_DOWN) / 0.05)
            effective_alpha = effective_alpha * (1 - decay) - 0.0008 * decay

        # Apply today's market move to the existing open position (mark-to-market).
        pnl_today = open_notional * (
            policy.beta * today_return + (effective_alpha if open_notional > 0 else 0)
        )
        equity = max(0.0, equity + pnl_today)
        peak_equity = max(peak_equity, equity)

        # Build the state the policy gets to see and ask for a decision.
        state = MarketState(
            day=day_idx,
            today_return=today_return,
            realized_vol=realized_vol,
            trailing_return_10d=trailing_return_10d,
            equity=equity,
            peak_equity=peak_equity,
            open_notional=open_notional,
            days_since_entry=days_since_entry if open_notional > 0 else 0,
        )
        action = decide_action(policy, state)

        # Slippage cost on any non-trivial fill — scales with current vol.
        # Real spreads widen in stress; this puts a small but real cost on
        # every entry/exit/trim, which is enough to invalidate strategies
        # that depend on tight execution to be profitable.
        if action.notional_delta != 0:
            stress_multiplier = 1.0 + max(0.0, (realized_vol - 0.01) / 0.01)
            slippage = (
                abs(action.notional_delta)
                * _fill_cost_bps(adversary, action)
                * stress_multiplier
            )
            equity = max(0.0, equity - slippage)

        # Apply the action.
        if action.kind == "enter":
            open_notional += action.notional_delta
            days_since_entry = 0
            entry_count += 1
            events.append(
                StressEvent(
                    day=day_idx,
                    kind="entry",
                    reason=action.reason,
                    equity_after=equity,
                    notional_after=open_notional,
                )
            )
            if currently_sitting:
                currently_sitting = False
                events.append(
                    StressEvent(
                        day=day_idx,
                        kind="sit_out_end",
                        reason="Re-engaged after sitting out.",
                        equity_after=equity,
                        notional_after=open_notional,
                    )
                )
        elif action.kind == "trim":
            open_notional = max(0.0, open_notional + action.notional_delta)
            events.append(
                StressEvent(
                    day=day_idx,
                    kind="trim",
                    reason=action.reason,
                    equity_after=equity,
                    notional_after=open_notional,
                )
            )
        elif action.kind == "exit":
            open_notional = 0.0
            exit_count += 1
            kind: EventKind = (
                "stop_loss_hit"
                if "stop loss" in action.reason.lower()
                else "exit"
            )
            events.append(
                StressEvent(
                    day=day_idx,
                    kind=kind,
                    reason=action.reason,
                    equity_after=equity,
                    notional_after=open_notional,
                )
            )
            days_since_entry = 0
        elif action.kind == "sit_out":
            sit_out_days += 1
            if not currently_sitting:
                currently_sitting = True
                events.append(
                    StressEvent(
                        day=day_idx,
                        kind="sit_out_start",
                        reason=action.reason,
                        equity_after=equity,
                        notional_after=open_notional,
                    )
                )
        else:
            # hold — just count the position-day.
            if open_notional > 0:
                days_since_entry += 1

        # Cap notional at 2× equity to prevent runaway leverage in edge cases.
        open_notional = min(open_notional, equity * 2.0)

        # Surface path-level annotations now (Lehman day, etc.).
        if day_idx in annotation_by_day:
            events.append(
                StressEvent(
                    day=day_idx,
                    kind="annotation",
                    reason=annotation_by_day[day_idx],
                    equity_after=equity,
                    notional_after=open_notional,
                )
            )

        dd = 0.0 if peak_equity == 0 else max(0.0, (peak_equity - equity) / peak_equity)
        if dd > 0.005:
            days_in_dd += 1

        equity_curve.append(equity)
        drawdown_curve.append(dd)
        notional_curve.append(open_notional)

    # Pin peak / trough events at their day indices.
    if equity_curve:
        max_idx = max(range(len(equity_curve)), key=lambda i: equity_curve[i])
        min_idx = min(range(len(equity_curve)), key=lambda i: equity_curve[i])
        if max_idx > 0:
            events.append(
                StressEvent(
                    day=max_idx,
                    kind="peak_equity",
                    reason=f"Equity peak: ${equity_curve[max_idx]:,.0f}.",
                    equity_after=equity_curve[max_idx],
                    notional_after=notional_curve[max_idx],
                )
            )
        if min_idx > 0:
            events.append(
                StressEvent(
                    day=min_idx,
                    kind="trough_equity",
                    reason=f"Equity trough: ${equity_curve[min_idx]:,.0f}.",
                    equity_after=equity_curve[min_idx],
                    notional_after=notional_curve[min_idx],
                )
            )

    events.sort(key=lambda e: (e.day, e.kind))

    max_dd, recovery = _max_drawdown_and_recovery(equity_curve)
    total_return = (equity_curve[-1] - start_equity) / start_equity

    result_data = {
        "total_return": total_return,
        "max_drawdown": max_dd,
        "recovery_days": recovery,
        "sit_out_days": sit_out_days,
        "entry_count": entry_count,
        "exit_count": exit_count,
    }

    narrative = _compose_narrative(dna, policy, path, result_data)

    return StressResult(
        regime_id=path.regime_id,
        days=days,
        equity_curve=equity_curve,
        drawdown_curve=drawdown_curve,
        notional_curve=notional_curve,
        events=events,
        total_return=total_return,
        max_drawdown=max_dd,
        days_in_drawdown=days_in_dd,
        recovery_days=recovery,
        sit_out_days=sit_out_days,
        entry_count=entry_count,
        exit_count=exit_count,
        policy_summary=policy.to_dict(),
        path_summary={
            "regime_id": path.regime_id,
            "name": path.name,
            "description": path.description,
            "flavor": path.flavor,
        },
        narrative=narrative,
    )
