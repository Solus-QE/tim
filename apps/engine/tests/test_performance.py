"""Tests for the performance metrics computation."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from decimal import Decimal

from engine.analytics import compute_metrics
from engine.verification import Trade, TradeSide


def _make_round_trip(buy_price: Decimal, sell_price: Decimal, days_offset: int) -> list[Trade]:
    base = datetime(2026, 1, 1, 14, 30, 0, tzinfo=timezone.utc)
    return [
        Trade(
            instrument="AAPL",
            side=TradeSide.BUY,
            qty=Decimal("10"),
            price=buy_price,
            executed_at=base + timedelta(days=days_offset),
            alpaca_exec_id=f"buy_{days_offset}",
            alpaca_account="U1",
        ),
        Trade(
            instrument="AAPL",
            side=TradeSide.SELL,
            qty=Decimal("10"),
            price=sell_price,
            executed_at=base + timedelta(days=days_offset + 1),
            alpaca_exec_id=f"sell_{days_offset}",
            alpaca_account="U1",
        ),
    ]


def test_empty_trade_list_returns_zero_metrics() -> None:
    metrics = compute_metrics([])
    assert metrics.trade_count == 0
    assert metrics.total_return == Decimal("0")
    assert metrics.sharpe is None
    assert metrics.win_rate is None


def test_single_winning_round_trip() -> None:
    trades = _make_round_trip(Decimal("100"), Decimal("110"), 0)
    metrics = compute_metrics(trades, starting_equity=Decimal("100000"))
    # PnL = (110 - 100) * 10 = 100
    assert metrics.ending_equity == Decimal("100100")
    assert metrics.total_return == Decimal("0.001")
    assert metrics.win_rate == Decimal("1")
    assert metrics.trade_count == 2


def test_single_losing_round_trip() -> None:
    trades = _make_round_trip(Decimal("100"), Decimal("90"), 0)
    metrics = compute_metrics(trades, starting_equity=Decimal("100000"))
    # PnL = (90 - 100) * 10 = -100
    assert metrics.ending_equity == Decimal("99900")
    assert metrics.win_rate == Decimal("0")


def test_max_drawdown_positive_fraction() -> None:
    # Win, then big loss
    trades = [
        *_make_round_trip(Decimal("100"), Decimal("120"), 0),  # +200
        *_make_round_trip(Decimal("100"), Decimal("80"), 5),  # -200
    ]
    metrics = compute_metrics(trades, starting_equity=Decimal("100000"))
    # Peak = 100200, trough = 100000, dd = 200/100200 ~ 0.001996
    assert metrics.max_drawdown > Decimal("0")
    assert metrics.max_drawdown < Decimal("0.01")


def test_mixed_round_trips_produce_fractional_win_rate() -> None:
    trades = [
        *_make_round_trip(Decimal("100"), Decimal("110"), 0),  # win
        *_make_round_trip(Decimal("100"), Decimal("90"), 5),  # loss
        *_make_round_trip(Decimal("100"), Decimal("105"), 10),  # win
    ]
    metrics = compute_metrics(trades)
    # 2 wins out of 3 closes
    assert metrics.win_rate is not None
    assert abs(metrics.win_rate - Decimal("2") / Decimal("3")) < Decimal("0.0001")
