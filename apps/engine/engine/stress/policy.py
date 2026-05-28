"""Behavioral trading policy derived from observed history.

A policy is a *deterministic decision function*: given market state today,
what would this trader do? It is the actionable counterpart to the
statistical fingerprint in `dna.py`.

Why this and not Monte Carlo?
    Monte Carlo aggregates many random outcomes into a distribution. The
    inverse — single deterministic path per scenario — answers the harder
    question: *given this market played out, which day did the strategy
    break?* You can show that next to the trader's actual recorded path
    and reason about specific causal events.

This module is rules-based, no LLM. Deterministic across runs. Same DNA +
same market path always yield the same equity curve. That property is
what makes the engine's content-keyed cache trustworthy.

Inspired by the agent-as-decision-maker frame in MiroFish (one of the
projects the roadmap references), but with no LLM dependency — finance is
a domain where determinism and auditability matter more than the
qualitative reasoning LLMs bring.
"""

from __future__ import annotations

import statistics
from dataclasses import dataclass
from typing import Literal

from engine.stress.dna import StrategyDNA

ActionKind = Literal["enter", "scale_up", "trim", "exit", "hold", "sit_out"]


@dataclass(frozen=True, slots=True)
class MarketState:
    """What the policy gets to see each day. Strictly observable info —
    no peeking at future returns, no global knowledge."""

    day: int
    # Today's market return.
    today_return: float
    # Trailing 10-day realized vol (stdev of returns).
    realized_vol: float
    # Trailing 10-day cumulative return — proxy for "what regime am I in."
    trailing_return_10d: float
    # Current account equity.
    equity: float
    # Equity at the most recent peak — used for drawdown-aware behavior.
    peak_equity: float
    # Currently-open notional exposure (dollars committed to long positions).
    open_notional: float
    # Days since we last entered a new position. Reset to 0 on entry.
    days_since_entry: int


@dataclass(frozen=True, slots=True)
class Action:
    """A single policy decision. Plain data — the simulator applies it."""

    kind: ActionKind
    # Dollar delta to open exposure. Positive for entries/scale-ups, negative
    # for trims/exits, zero for hold/sit_out.
    notional_delta: float
    # Plain-English reason. Surfaces in the narrative; never machine-parsed.
    reason: str


@dataclass(frozen=True, slots=True)
class BehaviorPolicy:
    """Decision policy derived from a StrategyDNA.

    The DNA provides statistics; the policy provides rules. We translate
    observed behavior into thresholds the simulator can step through
    day-by-day:

      - `base_notional_pct` — how much of equity gets deployed per active day.
        Derived from the DNA's median notional vs. SIM_START_EQUITY.
      - `activity_rate` — fraction of days the policy is active at all.
      - `target_hold_days` — how long the policy prefers to hold before
        considering exit. From DNA.median_hold_days.
      - `profit_target_pct` — exit when a position is up this much. From
        DNA.avg_win_pct (we treat the trader's observed avg win as their
        implicit profit target).
      - `stop_loss_pct` — exit when a position is down this much. From
        DNA.avg_loss_pct.
      - `vol_sensitivity` — how aggressively the policy trims size when
        realized vol spikes. Inferred from sizing model.
      - `drawdown_aversion` — how aggressively the policy reduces activity
        when account is in drawdown. From observed max_concurrent collapse
        patterns (if we had them) — for now, a sensible default per sizing
        model.
    """

    base_notional_pct: float  # 0.0–1.0, fraction of equity per active day
    activity_rate: float  # 0.0–1.0, fraction of days active
    target_hold_days: float
    profit_target_pct: float  # exit threshold above entry
    stop_loss_pct: float  # exit threshold below entry (positive number)
    vol_sensitivity: float  # 0.0–1.0, higher = more aggressive trimming
    drawdown_aversion: float  # 0.0–1.0, higher = sit out more in DD
    beta: float  # market-exposure coefficient applied to today's return
    per_day_alpha: float  # expected daily edge above market, post-cost

    @classmethod
    def from_dna(cls, dna: StrategyDNA, sim_start_equity: float = 100_000.0) -> "BehaviorPolicy":
        """Distill statistical DNA into actionable rules. Deterministic.

        Notional sizing here is *confidence-based*, not a literal copy of
        the trader's observed dollar size. The stress test answers
        "what would this strategy do at $100K of risk capital?" — if we
        used observed notional directly, a trader who happened to size
        positions at $5K per ticket would get a stress test where the
        equity line barely moves, no matter the regime. Calibrating to
        confidence (effectively: how exposed would this strategy be if
        scaled to a meaningful account) keeps the simulation legible
        across traders with very different capital footprints.
        """

        # Confidence-based sizing. Start from observed notional as a hint;
        # if it's a small fraction of sim equity, scale up because what
        # we're stressing is the *strategy*, not the position size.
        if dna.typical_notional_usd > 0 and sim_start_equity > 0:
            observed_fraction = dna.typical_notional_usd / sim_start_equity
            if observed_fraction < 0.10:
                # Trader is sizing to a smaller account; scale up so the
                # stress test sees meaningful exposure (cap at 60%).
                base_notional_pct = min(0.60, max(0.20, observed_fraction * 8))
            else:
                base_notional_pct = min(0.80, observed_fraction)
        else:
            base_notional_pct = 0.30

        # Activity: how often were they trading?
        activity_rate = max(0.05, min(0.95, dna.trades_per_year / 252.0))

        # Hold preference.
        target_hold = max(0.5, dna.median_hold_days or 5.0)

        # Profit target / stop loss from observed outcomes.
        profit_target = max(0.005, min(0.10, dna.avg_win_pct or 0.025))
        stop_loss = max(0.005, min(0.10, abs(dna.avg_loss_pct or 0.018)))

        # Sizing-model-specific sensitivities. Leverage-scaled traders are
        # typically the *least* drawdown-aware; equal-risk are the most.
        if dna.sizing_model == "equal-risk":
            vol_sensitivity = 0.7
            drawdown_aversion = 0.6
        elif dna.sizing_model == "notional-fixed":
            vol_sensitivity = 0.2
            drawdown_aversion = 0.3
        elif dna.sizing_model == "leverage-scaled":
            vol_sensitivity = 0.1
            drawdown_aversion = 0.15
        else:
            vol_sensitivity = 0.4
            drawdown_aversion = 0.4

        # Beta: how much of the market move does the trader capture?
        # Higher win_rate ⇒ more directional, higher beta. Bounded [0.4, 1.1].
        win_rate = dna.win_rate if dna.win_rate is not None else 0.5
        beta = max(0.4, min(1.1, 0.5 + win_rate))

        # Per-day alpha: expected edge per active day, post all costs.
        # Compute from realized total return spread over the history.
        # If the trader's avg_win/loss are known: edge per round trip
        # = win_rate * avg_win + (1-win_rate) * avg_loss.
        # Distribute that across active days.
        if dna.avg_win_pct is not None and dna.avg_loss_pct is not None:
            per_trip_edge = win_rate * dna.avg_win_pct + (1 - win_rate) * dna.avg_loss_pct
        else:
            per_trip_edge = 0.005
        # ~2 fills per round trip; trades_per_year already counts fills.
        round_trips_per_year = max(1.0, dna.trades_per_year / 2.0)
        # Distribute over only the active days; cap to prevent absurd alpha.
        per_day_alpha = max(
            -0.01,
            min(0.01, (per_trip_edge * round_trips_per_year) / 252.0),
        )

        return cls(
            base_notional_pct=base_notional_pct,
            activity_rate=activity_rate,
            target_hold_days=target_hold,
            profit_target_pct=profit_target,
            stop_loss_pct=stop_loss,
            vol_sensitivity=vol_sensitivity,
            drawdown_aversion=drawdown_aversion,
            beta=beta,
            per_day_alpha=per_day_alpha,
        )

    def to_dict(self) -> dict[str, float]:
        return {
            "base_notional_pct": self.base_notional_pct,
            "activity_rate": self.activity_rate,
            "target_hold_days": self.target_hold_days,
            "profit_target_pct": self.profit_target_pct,
            "stop_loss_pct": self.stop_loss_pct,
            "vol_sensitivity": self.vol_sensitivity,
            "drawdown_aversion": self.drawdown_aversion,
            "beta": self.beta,
            "per_day_alpha": self.per_day_alpha,
        }


def _drawdown_pct(equity: float, peak: float) -> float:
    """Current drawdown as a positive fraction (0 = at peak)."""
    if peak <= 0:
        return 0.0
    return max(0.0, (peak - equity) / peak)


def decide_action(policy: BehaviorPolicy, state: MarketState) -> Action:
    """Decide what the policy would do today. Pure function.

    Decision tree (deterministic, no randomness):

      1. If in deep drawdown beyond aversion threshold → sit out.
      2. If realized vol spikes well above norm → trim size proportional
         to vol_sensitivity.
      3. If position has been held past target and we're profitable → exit.
      4. If unrealized loss exceeds stop_loss threshold → exit.
      5. If no position and equity allows → enter at base_notional_pct.
      6. Otherwise → hold.

    The simulator passes the resulting Action to a separate `apply_action`
    step that updates equity and positions.
    """
    dd = _drawdown_pct(state.equity, state.peak_equity)

    # Step 1 — drawdown aversion. The deeper the DD, the higher the bar to
    # trade. Real strategies hesitate before deep DD thresholds — we
    # calibrate so a "high-aversion" policy sits out at ~5% DD and a
    # "low-aversion" one tolerates ~15%. Anchored below most policies' typical
    # max DDs so the threshold actually fires in stress regimes.
    dd_threshold = max(0.04, 0.08 - 0.08 * policy.drawdown_aversion)
    if dd > dd_threshold and state.open_notional <= 0:
        return Action(
            kind="sit_out",
            notional_delta=0.0,
            reason=(
                f"In {dd * 100:.1f}% drawdown (threshold {dd_threshold * 100:.1f}%) — "
                f"policy waits for recovery before re-entering."
            ),
        )

    # Step 2 — vol spike trim. If realized vol is well above the typical
    # equity-vol baseline of ~1% daily, scale exposure inversely.
    vol_baseline = 0.01
    if state.realized_vol > vol_baseline * 2 and state.open_notional > 0:
        trim_fraction = min(
            0.9,
            policy.vol_sensitivity * (state.realized_vol / vol_baseline - 1),
        )
        if trim_fraction > 0.15:
            return Action(
                kind="trim",
                notional_delta=-state.open_notional * trim_fraction,
                reason=(
                    f"10-day realized vol {state.realized_vol * 100:.2f}% — "
                    f"policy trims exposure by {trim_fraction * 100:.0f}%."
                ),
            )

    # Step 3 / 4 — position management. We're holding; should we exit?
    if state.open_notional > 0:
        # Real stops slip in fast markets. When realized vol is high, gap risk
        # means the actual exit comes in worse than the threshold suggests —
        # we model that by requiring a *deeper* underwater move before the
        # policy is willing to call it. This is the realism we were missing:
        # policies that look great in calm conditions hold losers in stress.
        vol_factor = max(1.0, state.realized_vol / 0.01)  # ≥1 in stress
        effective_stop = policy.stop_loss_pct * vol_factor

        if state.days_since_entry >= policy.target_hold_days * 0.8:
            if state.trailing_return_10d >= policy.profit_target_pct:
                return Action(
                    kind="exit",
                    notional_delta=-state.open_notional,
                    reason=(
                        f"Hit profit target ({state.trailing_return_10d * 100:+.1f}% "
                        f"over last 10 days, target {policy.profit_target_pct * 100:.1f}%)."
                    ),
                )
        if state.trailing_return_10d <= -effective_stop:
            return Action(
                kind="exit",
                notional_delta=-state.open_notional,
                reason=(
                    f"Hit stop loss ({state.trailing_return_10d * 100:+.1f}% over "
                    f"last 10 days, vol-adjusted threshold "
                    f"-{effective_stop * 100:.1f}%)."
                ),
            )
        # Otherwise, hold the existing position.
        return Action(kind="hold", notional_delta=0.0, reason="Holding open position.")

    # Step 5 — entry. We have no open position, no drawdown veto, no vol
    # spike. Check activity rate; the policy is sparse.
    # Use a deterministic day-of-year heuristic so the same path produces
    # the same entry days — no RNG inside the simulator.
    days_per_trade = max(1, int(round(1.0 / policy.activity_rate)))
    if state.day % days_per_trade != 0:
        return Action(kind="hold", notional_delta=0.0, reason="Idle day (within activity cadence).")

    new_notional = state.equity * policy.base_notional_pct
    if new_notional < 100:
        return Action(
            kind="sit_out",
            notional_delta=0.0,
            reason="Equity too small for a meaningful position — sitting out.",
        )
    return Action(
        kind="enter",
        notional_delta=new_notional,
        reason=(
            f"No open position; opening {new_notional / state.equity * 100:.0f}% "
            f"of equity at base sizing."
        ),
    )


def derive_trailing_metrics(returns: list[float], today_idx: int) -> tuple[float, float]:
    """Compute (10-day realized vol, 10-day trailing return) at `today_idx`.

    Both are observable to the policy today. We use 10 days as the lookback
    because most published trading strategies key off ~2-week windows.
    """
    start = max(0, today_idx - 10)
    window = returns[start : today_idx + 1]
    if len(window) < 2:
        return 0.01, 0.0
    realized_vol = statistics.pstdev(window)
    trailing_return = sum(window)  # log-return-ish approximation; fine for stress
    return realized_vol, trailing_return
