"""Performance metrics derived from a sequence of trades.

We compute the standard quant metrics every accredited investor will ask
about: total return, Sharpe ratio, Sortino ratio, max drawdown, monthly
return, win rate. The math is intentionally simple and well-commented so a
reviewer (or YC partner) can verify it by eye.

Assumptions:
- All trades are closed positions or contribute to a single running equity
  curve. For Phase 0 we assume a long-only single-asset toy strategy on top
  of the seeded trades; later phases will reconstruct positions properly
  from fills via FIFO matching.
- Starting equity is supplied (defaults to $100K) so the user can re-base.
- Risk-free rate is 0% by default for Sharpe/Sortino. Phase 1 will plug in
  the actual T-bill rate from FRED.
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from datetime import UTC, datetime
from decimal import Decimal

from engine.verification.hash_chain import Trade, TradeSide

DEFAULT_STARTING_EQUITY = Decimal("100000")
TRADING_DAYS_PER_YEAR = 252


@dataclass(frozen=True, slots=True)
class EquityPoint:
    at: datetime
    equity: Decimal
    realized_pnl: Decimal


@dataclass(frozen=True, slots=True)
class PerformanceMetrics:
    starting_equity: Decimal
    ending_equity: Decimal
    total_return: Decimal
    monthly_return: Decimal | None
    sharpe: Decimal | None
    sortino: Decimal | None
    max_drawdown: Decimal
    win_rate: Decimal | None
    trade_count: int


def equity_curve(
    trades: list[Trade],
    starting_equity: Decimal = DEFAULT_STARTING_EQUITY,
) -> list[EquityPoint]:
    """Reconstruct an equity curve from a sequence of executed trades.

    Phase 0 model: we track FIFO open lots per instrument. A SELL closes
    against the oldest open lot; PnL = (sell_price - lot_entry) * qty.
    Equity = starting_equity + cumulative realized PnL. This is a
    simplification (no mark-to-market on open positions) but is correct
    and verifiable for a closed-trade history.
    """
    open_lots: dict[str, list[tuple[Decimal, Decimal]]] = {}
    cumulative_pnl = Decimal("0")
    curve: list[EquityPoint] = []

    for trade in trades:
        lots = open_lots.setdefault(trade.instrument, [])
        if trade.side == TradeSide.BUY:
            lots.append((trade.qty, trade.price))
        else:  # SELL
            remaining = trade.qty
            realized = Decimal("0")
            while remaining > 0 and lots:
                lot_qty, lot_price = lots[0]
                close_qty = min(remaining, lot_qty)
                realized += close_qty * (trade.price - lot_price)
                remaining -= close_qty
                if close_qty == lot_qty:
                    lots.pop(0)
                else:
                    lots[0] = (lot_qty - close_qty, lot_price)
            # If `remaining` > 0 we'd be shorting; we ignore that for Phase 0
            # (the seeded demo trader doesn't short). Phase 1 will model it.
            cumulative_pnl += realized

        curve.append(
            EquityPoint(
                at=trade.executed_at,
                equity=starting_equity + cumulative_pnl,
                realized_pnl=cumulative_pnl,
            )
        )
    return curve


def compute_metrics(
    trades: list[Trade],
    starting_equity: Decimal = DEFAULT_STARTING_EQUITY,
) -> PerformanceMetrics:
    """Compute the standard performance metrics from a trade list."""
    if not trades:
        return PerformanceMetrics(
            starting_equity=starting_equity,
            ending_equity=starting_equity,
            total_return=Decimal("0"),
            monthly_return=None,
            sharpe=None,
            sortino=None,
            max_drawdown=Decimal("0"),
            win_rate=None,
            trade_count=0,
        )

    curve = equity_curve(trades, starting_equity)
    ending = curve[-1].equity
    total_return = (ending - starting_equity) / starting_equity

    # Daily returns from the equity curve. We snap each point to its UTC
    # date so multiple intraday trades collapse to one daily observation.
    daily_equity: dict[str, Decimal] = {}
    for point in curve:
        day = point.at.astimezone(UTC).date().isoformat()
        daily_equity[day] = point.equity  # last observation of the day wins

    days_sorted = sorted(daily_equity.keys())
    daily_returns: list[float] = []
    prev_eq = starting_equity
    for day in days_sorted:
        eq = daily_equity[day]
        if prev_eq > 0:
            daily_returns.append(float((eq - prev_eq) / prev_eq))
        prev_eq = eq

    sharpe = _annualized_sharpe(daily_returns)
    sortino = _annualized_sortino(daily_returns)
    max_dd = _max_drawdown([float(p.equity) for p in curve], float(starting_equity))

    win_rate = _win_rate_from_round_trips(trades)
    monthly_return = _trailing_period_return(curve, days=30, starting_equity=starting_equity)

    return PerformanceMetrics(
        starting_equity=starting_equity,
        ending_equity=ending,
        total_return=total_return,
        monthly_return=monthly_return,
        sharpe=Decimal(repr(sharpe)) if sharpe is not None else None,
        sortino=Decimal(repr(sortino)) if sortino is not None else None,
        max_drawdown=Decimal(repr(max_dd)),
        win_rate=Decimal(repr(win_rate)) if win_rate is not None else None,
        trade_count=len(trades),
    )


def _annualized_sharpe(daily_returns: list[float], rf: float = 0.0) -> float | None:
    if len(daily_returns) < 2:
        return None
    excess = [r - rf / TRADING_DAYS_PER_YEAR for r in daily_returns]
    mean = sum(excess) / len(excess)
    variance = sum((x - mean) ** 2 for x in excess) / (len(excess) - 1)
    std = math.sqrt(variance)
    if std == 0:
        return None
    return (mean / std) * math.sqrt(TRADING_DAYS_PER_YEAR)


def _annualized_sortino(daily_returns: list[float], rf: float = 0.0) -> float | None:
    if len(daily_returns) < 2:
        return None
    excess = [r - rf / TRADING_DAYS_PER_YEAR for r in daily_returns]
    mean = sum(excess) / len(excess)
    downside = [min(0.0, x) for x in excess]
    downside_variance = sum(x**2 for x in downside) / len(downside)
    downside_std = math.sqrt(downside_variance)
    if downside_std == 0:
        # No losing days at all - return is infinite Sortino, which is not
        # meaningful. Caller should treat None as "insufficient data".
        return None
    return (mean / downside_std) * math.sqrt(TRADING_DAYS_PER_YEAR)


def _max_drawdown(equity_points: list[float], starting: float) -> float:
    """Max drawdown as a positive fraction (e.g. 0.123 = 12.3% peak-to-trough)."""
    peak = starting
    max_dd = 0.0
    for eq in equity_points:
        peak = max(peak, eq)
        if peak > 0:
            dd = (peak - eq) / peak
            max_dd = max(max_dd, dd)
    return max_dd


def _win_rate_from_round_trips(trades: list[Trade]) -> float | None:
    """Fraction of FIFO-matched closes that ended at a profit.

    Same FIFO logic as equity_curve; we recompute here rather than thread
    the data through, because it keeps each function easy to reason about.
    """
    open_lots: dict[str, list[tuple[Decimal, Decimal]]] = {}
    wins = 0
    closes = 0
    for trade in trades:
        lots = open_lots.setdefault(trade.instrument, [])
        if trade.side == TradeSide.BUY:
            lots.append((trade.qty, trade.price))
        else:
            remaining = trade.qty
            while remaining > 0 and lots:
                lot_qty, lot_price = lots[0]
                close_qty = min(remaining, lot_qty)
                pnl = close_qty * (trade.price - lot_price)
                closes += 1
                if pnl > 0:
                    wins += 1
                remaining -= close_qty
                if close_qty == lot_qty:
                    lots.pop(0)
                else:
                    lots[0] = (lot_qty - close_qty, lot_price)
    if closes == 0:
        return None
    return wins / closes


def _trailing_period_return(
    curve: list[EquityPoint],
    days: int,
    starting_equity: Decimal,
) -> Decimal | None:
    """Return over the trailing N days ending at the last point.

    If the curve doesn't span N days, returns None (caller should hide
    the metric rather than misrepresent a short history as a "1-month" return).
    """
    if not curve:
        return None
    last = curve[-1]
    cutoff = last.at - _days(days)
    baseline_equity: Decimal | None = None
    for point in curve:
        if point.at <= cutoff:
            baseline_equity = point.equity
        else:
            break
    if baseline_equity is None:
        # All points are within the trailing window - use the first one as
        # baseline only if the curve spans at least the requested days.
        if (last.at - curve[0].at).days < days:
            return None
        baseline_equity = starting_equity
    if baseline_equity <= 0:
        return None
    return (last.equity - baseline_equity) / baseline_equity


def _days(n: int):
    from datetime import timedelta

    return timedelta(days=n)
