"""Strategy DNA — descriptive behavior fingerprint distilled from a trader's chain.

What's in here is intentionally *observable behavior only*, never the
trader's actual rules. Many traders' algorithms are proprietary; the DNA
captures what we can see — and what the simulator needs.

The DNA is the input contract for the behavioral simulator. If the DNA
is wrong, simulations are wrong. So the math here is conservative:

- We measure, we don't infer. Win rate is "fraction of closed round-trips
  that profited," not "what we think the trader's edge is."
- We use medians, not means, for hold periods (skewed distributions).
- We bucket sizing into a small number of categories ("equal-risk",
  "notional-fixed", "leverage-scaled") rather than inventing a continuous
  model — buckets are robust to small sample sizes.

The output is a JSON-serializable dict so it can be stored as Postgres
JSONB and round-tripped to the web layer cleanly.
"""

from __future__ import annotations

import hashlib
import statistics
from collections import Counter
from dataclasses import dataclass
from datetime import datetime
from decimal import Decimal
from typing import Any, Literal

from engine.verification.hash_chain import Trade, TradeSide

# Bucket label for sizing model. The simulator interprets these:
#   "equal-risk"        — sizes positions to a target dollar risk per trade
#   "notional-fixed"    — sizes positions to a fixed dollar amount
#   "leverage-scaled"   — sizes proportionally to account equity (martingale-ish)
SizingModel = Literal["equal-risk", "notional-fixed", "leverage-scaled", "unknown"]


@dataclass(frozen=True, slots=True)
class StrategyDNA:
    """Behavior fingerprint suitable for behavioral simulation.

    Stored as JSON in `strategy_dnas.dnaJson`; the `to_dict()` method
    defines the exact serialization contract. Keep that stable across
    versions — bumping `schema_version` is how we evolve.
    """

    schema_version: str
    trader_slug: str
    chain_root: str
    # Universe -----------------------------------------------------------
    instruments: list[tuple[str, float]]  # (symbol, share of trade count), top-N + Other
    instrument_count: int
    # Sizing -------------------------------------------------------------
    sizing_model: SizingModel
    typical_notional_usd: float  # median notional per open trade
    notional_p10_usd: float
    notional_p90_usd: float
    # Hold periods -------------------------------------------------------
    median_hold_days: float
    p10_hold_days: float
    p90_hold_days: float
    # Outcome distribution -----------------------------------------------
    win_rate: float | None
    avg_win_pct: float | None  # mean % return on winning round trips
    avg_loss_pct: float | None  # mean % return on losing round trips (negative)
    # Activity -----------------------------------------------------------
    trades_per_year: float
    history_days: int
    closed_round_trips: int
    # Concurrency --------------------------------------------------------
    max_concurrent_positions: int  # observed max parallel open positions

    def to_dict(self) -> dict[str, Any]:
        """JSON-serializable representation. Stable across DNA versions
        as long as schema_version stays the same."""
        return {
            "schema_version": self.schema_version,
            "trader_slug": self.trader_slug,
            "chain_root": self.chain_root,
            "instruments": [
                {"symbol": s, "share": share} for s, share in self.instruments
            ],
            "instrument_count": self.instrument_count,
            "sizing_model": self.sizing_model,
            "typical_notional_usd": self.typical_notional_usd,
            "notional_p10_usd": self.notional_p10_usd,
            "notional_p90_usd": self.notional_p90_usd,
            "median_hold_days": self.median_hold_days,
            "p10_hold_days": self.p10_hold_days,
            "p90_hold_days": self.p90_hold_days,
            "win_rate": self.win_rate,
            "avg_win_pct": self.avg_win_pct,
            "avg_loss_pct": self.avg_loss_pct,
            "trades_per_year": self.trades_per_year,
            "history_days": self.history_days,
            "closed_round_trips": self.closed_round_trips,
            "max_concurrent_positions": self.max_concurrent_positions,
        }


SCHEMA_VERSION = "tim-dna/v1"
_TOP_N_INSTRUMENTS = 8


def _quantile(sorted_values: list[float], q: float) -> float:
    """q-quantile via nearest-rank. Cheap and deterministic; we don't need
    a textbook interpolation for sample sizes in the hundreds."""
    if not sorted_values:
        return 0.0
    if q <= 0:
        return sorted_values[0]
    if q >= 1:
        return sorted_values[-1]
    idx = int(q * (len(sorted_values) - 1))
    return sorted_values[idx]


def _chain_root_hint(trades: list[Trade]) -> str:
    """Lightweight content hash of the trade list used as a 'chain root'
    proxy when the caller doesn't supply one. Lets us de-dup DNA regen.
    """
    h = hashlib.sha256()
    for t in trades:
        h.update(t.instrument.encode())
        h.update(t.side.value.encode())
        h.update(str(t.qty).encode())
        h.update(str(t.price).encode())
        h.update(t.executed_at.isoformat().encode())
    return h.hexdigest()


def derive_dna(
    trades: list[Trade],
    trader_slug: str,
    chain_root: str | None = None,
) -> StrategyDNA:
    """Distill a trader's verified chain into a StrategyDNA.

    Deterministic: same trades → same DNA. The simulator uses this as
    input; the same input produces the same projections.
    """
    if not trades:
        return _empty_dna(trader_slug, chain_root or "0" * 64)

    root = chain_root or _chain_root_hint(trades)

    # ---- Instrument universe + concentration ------------------------------
    instrument_counts: Counter[str] = Counter(t.instrument for t in trades)
    total_trades = sum(instrument_counts.values())
    top_items = instrument_counts.most_common(_TOP_N_INSTRUMENTS)
    instruments: list[tuple[str, float]] = [
        (sym, count / total_trades) for sym, count in top_items
    ]
    if len(instrument_counts) > _TOP_N_INSTRUMENTS:
        other_count = sum(instrument_counts.values()) - sum(c for _, c in top_items)
        instruments.append(("Other", other_count / total_trades))

    # ---- FIFO closure pass -----------------------------------------------
    # Match each sell back to the oldest open lot per instrument; record
    # holding period, notional, and round-trip return %.
    open_lots: dict[str, list[tuple[Decimal, Decimal, datetime]]] = {}
    hold_days: list[float] = []
    notionals: list[float] = []
    round_trip_returns: list[float] = []
    max_concurrent = 0
    for t in trades:
        lots = open_lots.setdefault(t.instrument, [])
        if t.side == TradeSide.BUY:
            lots.append((t.qty, t.price, t.executed_at))
            notionals.append(float(t.qty * t.price))
        else:
            remaining = t.qty
            while remaining > 0 and lots:
                lot_qty, lot_price, lot_at = lots[0]
                close_qty = min(remaining, lot_qty)
                # Holding period in calendar days; clamp negative (out-of-order)
                # rows to zero rather than dropping — keeps the count honest.
                delta = (t.executed_at - lot_at).total_seconds() / 86_400.0
                hold_days.append(max(0.0, delta))
                if lot_price > 0:
                    round_trip_returns.append(float((t.price - lot_price) / lot_price))
                remaining -= close_qty
                if close_qty == lot_qty:
                    lots.pop(0)
                else:
                    lots[0] = (lot_qty - close_qty, lot_price, lot_at)
            if not lots:
                del open_lots[t.instrument]
        # Concurrent positions snapshot.
        current_open = sum(1 for lots in open_lots.values() if lots)
        max_concurrent = max(max_concurrent, current_open)

    # ---- Sizing classification --------------------------------------------
    # Heuristic: low CV → notional-fixed; moderate CV → equal-risk; high CV
    # and positive correlation with cumulative wins → leverage-scaled.
    sizing_model: SizingModel = "unknown"
    if len(notionals) >= 4:
        mean_n = statistics.fmean(notionals)
        if mean_n > 0:
            cv = statistics.pstdev(notionals) / mean_n
            if cv < 0.10:
                sizing_model = "notional-fixed"
            elif cv < 0.40:
                sizing_model = "equal-risk"
            else:
                sizing_model = "leverage-scaled"

    sorted_notionals = sorted(notionals)
    typical_notional = statistics.median(notionals) if notionals else 0.0

    # ---- Hold periods -----------------------------------------------------
    sorted_holds = sorted(hold_days)
    median_hold = statistics.median(sorted_holds) if sorted_holds else 0.0

    # ---- Outcome distribution --------------------------------------------
    wins = [r for r in round_trip_returns if r > 0]
    losses = [r for r in round_trip_returns if r < 0]
    win_rate = (len(wins) / len(round_trip_returns)) if round_trip_returns else None
    avg_win = statistics.fmean(wins) if wins else None
    avg_loss = statistics.fmean(losses) if losses else None

    # ---- Activity ---------------------------------------------------------
    first_at = trades[0].executed_at
    last_at = trades[-1].executed_at
    history_days = max(1, int((last_at - first_at).total_seconds() / 86_400.0))
    trades_per_year = (len(trades) * 365.0) / history_days

    return StrategyDNA(
        schema_version=SCHEMA_VERSION,
        trader_slug=trader_slug,
        chain_root=root,
        instruments=instruments,
        instrument_count=len(instrument_counts),
        sizing_model=sizing_model,
        typical_notional_usd=typical_notional,
        notional_p10_usd=_quantile(sorted_notionals, 0.10),
        notional_p90_usd=_quantile(sorted_notionals, 0.90),
        median_hold_days=median_hold,
        p10_hold_days=_quantile(sorted_holds, 0.10),
        p90_hold_days=_quantile(sorted_holds, 0.90),
        win_rate=win_rate,
        avg_win_pct=avg_win,
        avg_loss_pct=avg_loss,
        trades_per_year=trades_per_year,
        history_days=history_days,
        closed_round_trips=len(round_trip_returns),
        max_concurrent_positions=max_concurrent,
    )


def _empty_dna(trader_slug: str, chain_root: str) -> StrategyDNA:
    """The empty DNA — returned when the trade list is empty. All metrics
    are zero/None; the simulator detects this and produces a no-op report."""
    return StrategyDNA(
        schema_version=SCHEMA_VERSION,
        trader_slug=trader_slug,
        chain_root=chain_root,
        instruments=[],
        instrument_count=0,
        sizing_model="unknown",
        typical_notional_usd=0.0,
        notional_p10_usd=0.0,
        notional_p90_usd=0.0,
        median_hold_days=0.0,
        p10_hold_days=0.0,
        p90_hold_days=0.0,
        win_rate=None,
        avg_win_pct=None,
        avg_loss_pct=None,
        trades_per_year=0.0,
        history_days=0,
        closed_round_trips=0,
        max_concurrent_positions=0,
    )
