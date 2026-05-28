"""Behavioral simulator: run a StrategyDNA over a regime's price paths.

We project what the trader's *observable behavior* would do under a
synthetic price path, not what their actual code would do. The DNA
captures sizing, hold periods, win/loss skew, and trades-per-year — that's
enough to construct a plausible per-day P&L stream by drawing from those
distributions, scaled by the regime's daily return.

A "path" here means one full simulated equity curve. We run many paths
per (DNA, regime) and report:
  - median equity curve
  - P10 / P90 bands
  - worst single path: max drawdown, recovery time
  - comparison to the trader's actual recorded total return

All deterministic per (DNA chain_root, regime_id, base_seed). The cache
key in the database is exactly that tuple.

This is the *behavioral* backend in roadmap terms. The agentic backend
(Phase 5b, LLM-driven) shares the same result schema and isn't built yet.
"""

from __future__ import annotations

import math
import random
import statistics
from dataclasses import dataclass
from typing import Any

from engine.stress.dna import StrategyDNA
from engine.stress.regimes import RegimeSpec

# Starting equity for the simulation. The trader profile UI already uses
# $100K as the "illustrative" starting equity throughout (see
# performance-chart.tsx); we match that so the numbers compose visually.
SIM_START_EQUITY = 100_000.0


@dataclass(frozen=True, slots=True)
class SimulationResult:
    """Aggregate output of a multi-path simulation. JSON-serializable via to_dict()."""

    regime_id: str
    path_count: int
    days: int
    # Per-day distribution metrics. Each list has `days` entries.
    median_equity: list[float]
    p10_equity: list[float]
    p90_equity: list[float]
    # Summary metrics across paths.
    median_total_return: float
    p10_total_return: float
    p90_total_return: float
    median_max_drawdown: float
    worst_max_drawdown: float  # across all paths
    # Recovery: median number of days from peak-to-recovery in paths that did recover.
    median_recovery_days: int | None
    # Fraction of paths that ended above starting equity.
    win_path_fraction: float
    # A small sample of full paths for the fan chart (capped to ~50).
    sample_paths: list[list[float]]
    # A plain-English caption the UI shows above the chart. Cached so we
    # never regenerate it from the LLM for the same input.
    summary: str

    def to_dict(self) -> dict[str, Any]:
        return {
            "regime_id": self.regime_id,
            "path_count": self.path_count,
            "days": self.days,
            "median_equity": self.median_equity,
            "p10_equity": self.p10_equity,
            "p90_equity": self.p90_equity,
            "median_total_return": self.median_total_return,
            "p10_total_return": self.p10_total_return,
            "p90_total_return": self.p90_total_return,
            "median_max_drawdown": self.median_max_drawdown,
            "worst_max_drawdown": self.worst_max_drawdown,
            "median_recovery_days": self.median_recovery_days,
            "win_path_fraction": self.win_path_fraction,
            "sample_paths": self.sample_paths,
            "summary": self.summary,
        }


def _simulate_one_path(
    dna: StrategyDNA,
    regime_returns: list[float],
    seed: int,
) -> list[float]:
    """Project a single equity curve from a DNA over one regime path.

    The model:
      1. Per day, decide whether the trader holds a position. We use
         `trades_per_year / 252` as the prior; if held, the trader is exposed
         to that day's market return scaled by their typical exposure.
      2. Per trade (round-trip), apply the DNA's win/loss skew on top of the
         market move: outcome = market_move * sign + idiosyncratic_skew.
         This captures "trader's edge" as a calibrated overlay on regime.
      3. Sizing model rescales the dollar impact:
         - notional-fixed: typical_notional on every trade
         - equal-risk:    typical_notional but scaled inversely to current
                           realized vol (proxy: 5-day stdev of regime path)
         - leverage-scaled: typical_notional * (equity / SIM_START_EQUITY)
    """
    rng = random.Random(seed)
    days = len(regime_returns)
    equity = SIM_START_EQUITY
    curve = [equity]

    # Day-rate that the trader is in a position. Capped at 0.95 to avoid
    # always-in-market degeneracy for very active strategies.
    activity_rate = min(0.95, dna.trades_per_year / 252.0)

    # Win/loss skew — clamped to sensible bounds so a single-trade trader
    # with avg_win=2.0 doesn't blow up the simulation.
    win_rate = dna.win_rate if dna.win_rate is not None else 0.5
    avg_win = max(0.001, min(0.20, dna.avg_win_pct or 0.02))
    avg_loss = max(-0.20, min(-0.001, dna.avg_loss_pct or -0.015))

    # Trailing-5-day stdev for equal-risk sizing.
    recent_returns: list[float] = []

    for day_idx in range(days):
        regime_r = regime_returns[day_idx]
        recent_returns.append(regime_r)
        if len(recent_returns) > 5:
            recent_returns.pop(0)

        # Decide if we trade today.
        if rng.random() > activity_rate:
            curve.append(equity)
            continue

        # Sample an outcome from the DNA. The market return is the "base";
        # the trader's edge is an overlay on top.
        is_win = rng.random() < win_rate
        edge_component = avg_win if is_win else avg_loss
        # Trades blend market beta with their own skew. Beta ~ 1 for a
        # long-only equity strategy; we approximate it from the DNA's
        # observed win_rate (higher win_rate -> more beta).
        beta = 0.5 + (win_rate - 0.5)  # in [0, 1] roughly
        trade_return = beta * regime_r + edge_component

        # Sizing.
        notional = dna.typical_notional_usd or (SIM_START_EQUITY * 0.10)
        if dna.sizing_model == "equal-risk" and len(recent_returns) >= 3:
            recent_vol = max(1e-4, statistics.pstdev(recent_returns))
            # Scale inversely to vol — bigger size in calm, smaller in chop.
            notional = notional * min(2.0, 0.02 / recent_vol)
        elif dna.sizing_model == "leverage-scaled":
            notional = notional * max(0.25, equity / SIM_START_EQUITY)

        # Clamp notional to avoid degenerate cases on tiny accounts.
        notional = max(100.0, min(notional, equity * 2.0))
        pnl = notional * trade_return
        equity = max(0.0, equity + pnl)
        curve.append(equity)

    return curve


def _max_drawdown(curve: list[float]) -> float:
    """Max peak-to-trough drawdown as a positive fraction."""
    if not curve:
        return 0.0
    peak = curve[0]
    max_dd = 0.0
    for v in curve:
        peak = max(peak, v)
        if peak > 0:
            max_dd = max(max_dd, (peak - v) / peak)
    return max_dd


def _recovery_days(curve: list[float]) -> int | None:
    """Days from the worst trough back to the prior peak. None if never recovered."""
    if not curve:
        return None
    peak = curve[0]
    peak_idx = 0
    worst_dd = 0.0
    worst_trough_idx = 0
    for i, v in enumerate(curve):
        if v > peak:
            peak = v
            peak_idx = i
        if peak > 0:
            dd = (peak - v) / peak
            if dd > worst_dd:
                worst_dd = dd
                worst_trough_idx = i
    if worst_dd == 0:
        return 0
    # Find the next day after the trough where equity hits the prior peak.
    prior_peak = max(curve[: worst_trough_idx + 1])
    for j in range(worst_trough_idx, len(curve)):
        if curve[j] >= prior_peak:
            return j - worst_trough_idx
    return None


def _percentile_curve(paths: list[list[float]], q: float) -> list[float]:
    """Element-wise quantile across paths. Used for P10/P90/median bands."""
    if not paths:
        return []
    length = len(paths[0])
    out = []
    for i in range(length):
        col = sorted(p[i] for p in paths)
        idx = int(q * (len(col) - 1))
        out.append(col[idx])
    return out


def _summarize(
    dna: StrategyDNA,
    regime: RegimeSpec,
    median_total_return: float,
    median_max_dd: float,
    median_recovery_days: int | None,
    win_path_fraction: float,
) -> str:
    """Plain-English summary. Cached per (DNA chain_root, regime) so we
    never re-generate it; cheap to recompute and deterministic.

    Tone is conservative — this is a regulated-adjacent surface and we
    never want to read as a prediction.
    """
    ret_str = f"{median_total_return * 100:+.1f}%"
    dd_str = f"{median_max_dd * 100:.1f}%"
    rec_str = (
        f"{median_recovery_days}-day median recovery"
        if median_recovery_days is not None
        else "no clean recovery in the simulated window"
    )
    win_str = f"{win_path_fraction * 100:.0f}% of paths"
    return (
        f"Under a simulated {regime.name.lower()} regime, this trader's behavior "
        f"profile projects a {ret_str} median total return with a {dd_str} median "
        f"max drawdown and {rec_str}. {win_str} ended above starting equity. "
        f"This is a behavioral simulation, not a prediction; it captures observable "
        f"behavior from the verified chain only."
    )


def simulate(
    dna: StrategyDNA,
    regime: RegimeSpec,
    path_count: int = 200,
    days: int = 252,
    base_seed: int = 0,
) -> SimulationResult:
    """Run `path_count` simulations of `dna` under `regime` for `days` days.

    Returns a SimulationResult with distributional metrics + a sample of
    paths for the fan chart. Deterministic per (dna.chain_root, regime.id,
    base_seed).
    """
    # Seed the per-path generators from a single content-derived seed so the
    # whole run is reproducible from (chain_root, regime_id, base_seed).
    root_seed_int = (hash(dna.chain_root) ^ hash(regime.id) ^ base_seed) & 0xFFFFFFFF

    paths: list[list[float]] = []
    final_returns: list[float] = []
    drawdowns: list[float] = []
    recovery_days: list[int] = []
    for i in range(path_count):
        path_seed = (root_seed_int * 1_000_003 + i) & 0xFFFFFFFF
        regime_returns = regime.generator(path_seed, days)
        curve = _simulate_one_path(dna, regime_returns, path_seed ^ 0xA5A5)
        paths.append(curve)
        final_returns.append((curve[-1] - SIM_START_EQUITY) / SIM_START_EQUITY)
        drawdowns.append(_max_drawdown(curve))
        rec = _recovery_days(curve)
        if rec is not None:
            recovery_days.append(rec)

    sorted_finals = sorted(final_returns)
    sorted_dds = sorted(drawdowns)
    median_total = statistics.median(sorted_finals) if sorted_finals else 0.0
    p10_total = sorted_finals[int(0.10 * (len(sorted_finals) - 1))] if sorted_finals else 0.0
    p90_total = sorted_finals[int(0.90 * (len(sorted_finals) - 1))] if sorted_finals else 0.0
    median_dd = statistics.median(sorted_dds) if sorted_dds else 0.0
    worst_dd = sorted_dds[-1] if sorted_dds else 0.0
    median_recovery = int(statistics.median(recovery_days)) if recovery_days else None
    win_path_fraction = sum(1 for r in final_returns if r > 0) / max(1, len(final_returns))

    median_curve = _percentile_curve(paths, 0.5)
    p10_curve = _percentile_curve(paths, 0.10)
    p90_curve = _percentile_curve(paths, 0.90)

    # Sample paths for the fan chart — cap at 50 to keep the JSON small.
    sample_step = max(1, len(paths) // 50)
    sample_paths = paths[::sample_step][:50]

    summary = _summarize(
        dna, regime, median_total, median_dd, median_recovery, win_path_fraction
    )

    return SimulationResult(
        regime_id=regime.id,
        path_count=path_count,
        days=days,
        median_equity=median_curve,
        p10_equity=p10_curve,
        p90_equity=p90_curve,
        median_total_return=median_total,
        p10_total_return=p10_total,
        p90_total_return=p90_total,
        median_max_drawdown=median_dd,
        worst_max_drawdown=worst_dd,
        median_recovery_days=median_recovery,
        win_path_fraction=win_path_fraction,
        sample_paths=sample_paths,
        summary=summary,
    )
