"""Tests for the paper equity-curve builder (engine/paper/equity.py).

Pure, no DB / network. Pins: adaptive timeframe selection, and that equity is
marked at each bar (cash + held*close), moving with the market and evenly spaced.
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from decimal import Decimal

from engine.marketdata import Bar
from engine.paper import build_equity_curve, pick_timeframe


def test_pick_timeframe_scales_with_span() -> None:
    assert pick_timeframe(3600) == "1Min"  # ~1 hour
    assert pick_timeframe(3 * 86_400) == "5Min"
    assert pick_timeframe(10 * 86_400) == "15Min"
    assert pick_timeframe(30 * 86_400) == "1Hour"
    assert pick_timeframe(120 * 86_400) == "1Day"


def _bar(ts: datetime, close: float) -> Bar:
    return Bar(t=ts, close=Decimal(str(close)))


def test_curve_marks_position_at_each_bar() -> None:
    t0 = datetime(2024, 1, 2, 15, 0, tzinfo=UTC)
    t1 = t0 + timedelta(hours=1)
    t2 = t0 + timedelta(hours=2)
    fills = [("AAPL", "buy", Decimal("10"), Decimal("200"), t0)]
    bars = {"AAPL": [_bar(t0, 200), _bar(t1, 210), _bar(t2, 190)]}

    curve = build_equity_curve(Decimal("100000"), fills, bars)

    assert [p.at for p in curve] == [t0, t1, t2]
    # cash = 100000 - 10*200 = 98000; equity = cash + 10*close
    assert curve[0].equity == Decimal("100000")  # 98000 + 2000
    assert curve[1].equity == Decimal("100100")  # 98000 + 2100
    assert curve[2].equity == Decimal("99900")  # 98000 + 1900


def test_curve_handles_a_partial_sell() -> None:
    t0 = datetime(2024, 1, 2, 15, 0, tzinfo=UTC)
    t1 = t0 + timedelta(hours=1)
    fills = [
        ("AAPL", "buy", Decimal("10"), Decimal("200"), t0),
        ("AAPL", "sell", Decimal("4"), Decimal("210"), t1),
    ]
    bars = {"AAPL": [_bar(t0, 200), _bar(t1, 210)]}

    curve = build_equity_curve(Decimal("100000"), fills, bars)
    assert curve[0].equity == Decimal("100000")  # cash 98000 + 10*200
    # t1: cash 98000 + 4*210 = 98840; hold 6 @ 210 = 1260 -> 100100
    assert curve[1].equity == Decimal("100100")


def test_curve_empty_without_bars() -> None:
    fills = [("AAPL", "buy", Decimal("1"), Decimal("100"), datetime(2024, 1, 2, tzinfo=UTC))]
    assert build_equity_curve(Decimal("100000"), fills, {}) == []
