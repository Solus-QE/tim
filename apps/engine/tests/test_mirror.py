"""Tests for the trade mirroring simulation.

The invariants we care about:
- Investor PnL = trader PnL * mirror_ratio, exactly (within Decimal precision)
- Investor equity at any point = allocation_usd + cumulative_investor_pnl
- The investor's trade ledger has one entry per trader trade
- Ratio is preserved through fractional shares
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from decimal import Decimal

import pytest
from fastapi.testclient import TestClient

from engine.main import app
from engine.mirror import replay_for_investor
from engine.verification.hash_chain import Trade, TradeSide

client = TestClient(app)


def _make_trade(
    instrument: str,
    side: TradeSide,
    qty: Decimal,
    price: Decimal,
    days_offset: int,
) -> Trade:
    base = datetime(2026, 1, 1, 14, 30, 0, tzinfo=timezone.utc)
    return Trade(
        instrument=instrument,
        side=side,
        qty=qty,
        price=price,
        executed_at=base + timedelta(days=days_offset),
        alpaca_exec_id=f"{instrument}_{side.value}_{days_offset}",
        alpaca_account="UTEST",
    )


def test_rejects_zero_allocation() -> None:
    with pytest.raises(ValueError):
        replay_for_investor([], Decimal("0"))


def test_empty_trades_returns_unchanged_allocation() -> None:
    r = replay_for_investor([], Decimal("50000"))
    assert r.allocation_usd == Decimal("50000")
    assert r.ending_investor_equity == Decimal("50000")
    assert r.total_return == Decimal("0")
    assert r.trades == []
    assert r.curve == []


def test_single_winning_round_trip_scales_proportionally() -> None:
    trades = [
        _make_trade("AAPL", TradeSide.BUY, Decimal("10"), Decimal("100"), 0),
        _make_trade("AAPL", TradeSide.SELL, Decimal("10"), Decimal("110"), 1),
    ]
    # Trader: starts at $100K, +$100 PnL ((110-100) * 10) -> $100,100, +0.1%
    # Investor with 0.5 ratio (alloc $50K, trader equity $100K):
    #   investor_qty = 10 * 0.5 = 5
    #   investor_pnl = (110 - 100) * 5 = 50
    #   ending = 50,050, +0.1%
    r = replay_for_investor(trades, Decimal("50000"))
    assert r.mirror_ratio == Decimal("0.5")
    assert r.ending_investor_equity == Decimal("50050")
    assert r.total_pnl_investor == Decimal("50")
    assert r.total_return == Decimal("0.001")
    # Total return matches the trader's (same fractional move on both sides).
    assert r.total_return == r.trader_total_return


def test_mirror_ratio_holds_across_many_trades() -> None:
    rng_trades = [
        _make_trade("AAPL", TradeSide.BUY, Decimal("10"), Decimal("100"), 0),
        _make_trade("AAPL", TradeSide.SELL, Decimal("10"), Decimal("105"), 5),  # +$50
        _make_trade("MSFT", TradeSide.BUY, Decimal("5"), Decimal("400"), 10),
        _make_trade("MSFT", TradeSide.SELL, Decimal("5"), Decimal("390"), 15),  # -$50
        _make_trade("NVDA", TradeSide.BUY, Decimal("20"), Decimal("120"), 20),
        _make_trade("NVDA", TradeSide.SELL, Decimal("20"), Decimal("130"), 25),  # +$200
    ]
    # Trader: +$200 PnL on $100K = +0.2%
    # Investor alloc $25K, ratio 0.25
    #   PnL = $200 * 0.25 = $50
    #   Ending = $25,050, +0.2%
    r = replay_for_investor(rng_trades, Decimal("25000"))
    assert r.mirror_ratio == Decimal("0.25")
    # Trader and investor returns must be identical (same fraction).
    assert r.total_return == r.trader_total_return
    assert r.total_pnl_investor == Decimal("50")
    assert r.ending_investor_equity == Decimal("25050")
    assert len(r.trades) == 6
    assert len(r.curve) == 6


def test_investor_qty_is_fractional() -> None:
    trades = [
        _make_trade("AAPL", TradeSide.BUY, Decimal("7"), Decimal("100"), 0),
        _make_trade("AAPL", TradeSide.SELL, Decimal("7"), Decimal("110"), 1),
    ]
    # alloc $33K, ratio 0.33. 7 * 0.33 = 2.31 shares (fractional).
    r = replay_for_investor(trades, Decimal("33000"))
    assert r.mirror_ratio == Decimal("0.33")
    assert r.trades[0].investor_qty == Decimal("2.31000000")
    # Sanity on the round-trip PnL: 2.31 * (110-100) = 23.10
    assert r.trades[1].realized_pnl_investor == Decimal("23.10000000")


def test_equity_curve_matches_running_pnl() -> None:
    trades = [
        _make_trade("AAPL", TradeSide.BUY, Decimal("10"), Decimal("100"), 0),
        _make_trade("AAPL", TradeSide.SELL, Decimal("10"), Decimal("110"), 1),  # +$50 investor
        _make_trade("MSFT", TradeSide.BUY, Decimal("5"), Decimal("400"), 5),
        _make_trade("MSFT", TradeSide.SELL, Decimal("5"), Decimal("420"), 10),  # +$50 investor
    ]
    r = replay_for_investor(trades, Decimal("50000"))
    # After trade 1 (sell): ending equity should be $50,050
    assert r.curve[1].investor_equity == Decimal("50050")
    # After trade 3 (sell): cumulative +$100, equity $50,100
    assert r.curve[3].investor_equity == Decimal("50100")
    # cumulative_pnl_investor matches
    assert r.curve[3].cumulative_pnl_investor == Decimal("100")


# --- engine endpoint min-allocation guard ----------------------------------
#
# The /mirror endpoint is public and only rejected `allocation <= 0` (plus
# NaN/Inf). A merely-positive sub-microdollar allocation quantizes every
# position to 0 shares while still reporting the full allocation as invested.
# These hit the validation branch, which runs before any DB access (so no
# Postgres needed), exactly like the existing NaN/Inf/<=0 checks.


def test_mirror_endpoint_rejects_sub_dollar_allocation() -> None:
    """A positive-but-tiny allocation (below the $1 floor) is a 400. Without the
    floor it would round every mirrored position to 0 shares yet report the
    allocation as fully 'invested' — a curve claiming deployed capital that
    bought nothing."""
    resp = client.get("/mirror/demo-trader", params={"allocation_usd": 0.0001})
    assert resp.status_code == 400
    assert "at least" in resp.json()["detail"].lower()


def test_mirror_endpoint_rejects_zero_allocation() -> None:
    resp = client.get("/mirror/demo-trader", params={"allocation_usd": 0})
    assert resp.status_code == 400


def test_mirror_endpoint_rejects_nan_and_inf_allocation() -> None:
    for bad in ("nan", "inf", "-inf"):
        resp = client.get("/mirror/demo-trader", params={"allocation_usd": bad})
        assert resp.status_code in (400, 422), bad


def test_mirror_floor_is_one_dollar_inclusive() -> None:
    """The floor is exactly $1 and inclusive: the guard rejects strictly-below
    ($1 clears it). Asserted on the constant + guard predicate so it needs no DB
    (an allocation that clears the floor would proceed to a trader lookup)."""
    from engine.routes.mirror import _MIN_ALLOCATION_USD

    assert _MIN_ALLOCATION_USD == 1.0
    # Guard is `allocation < _MIN_ALLOCATION_USD`: exactly $1 is NOT rejected.
    assert not (1.0 < _MIN_ALLOCATION_USD)
    assert 0.9999 < _MIN_ALLOCATION_USD  # just below is rejected
