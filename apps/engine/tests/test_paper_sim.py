"""Tests for the paper-trading fill + mirror compute (engine/paper/sim.py).

Pure, no DB. Pins the invariants that matter:
  - mark price is deterministic and moves between ticks (so holding has an outcome),
  - a buy books no realized PnL; a later sell books FIFO PnL,
  - mirror fills are EXACTLY proportional (qty and PnL scaled by allocation/desk),
  - you cannot sell more than you hold (no Phase 1 shorting).
"""

from __future__ import annotations

from decimal import Decimal

import pytest

from engine.paper import OversellError, compute_order, held_qty, mark_price


def test_mark_price_is_deterministic_and_moves() -> None:
    assert mark_price("AAPL", 3) == mark_price("AAPL", 3)
    assert mark_price("AAPL", 3) != mark_price("AAPL", 4)
    assert mark_price("AAPL", 0) > 0
    # Unknown symbol still gets a stable positive mark.
    assert mark_price("ZZZZ", 1) == mark_price("ZZZZ", 1) > 0


def test_buy_books_no_pnl_and_mirror_scales_qty() -> None:
    r = compute_order(
        symbol="AAPL",
        side="buy",
        qty=Decimal("100"),
        desk_account_id="desk",
        desk_starting_equity=Decimal("100000"),
        desk_fills=[],
        mirrors=[("inv1", Decimal("10000"))],
    )
    assert r.trader_fill.realized_pnl_usd == Decimal("0.00")
    # ratio = 10000 / 100000 = 0.1  ->  qty 100 -> 10, same price, no slippage.
    assert r.mirror_fills[0].qty == Decimal("10.00000000")
    assert r.mirror_fills[0].price == r.fill_price == r.trader_fill.price


def test_sell_books_fifo_pnl_and_mirror_pnl_scales() -> None:
    buy_price = mark_price("AAPL", 0)  # tick 0: first desk fill
    desk_fills = [("AAPL", "buy", Decimal("100"), buy_price)]
    r = compute_order(
        symbol="AAPL",
        side="sell",
        qty=Decimal("100"),
        desk_account_id="desk",
        desk_starting_equity=Decimal("100000"),
        desk_fills=desk_fills,
        mirrors=[("inv1", Decimal("10000"))],
    )
    raw = Decimal("100") * (r.fill_price - buy_price)
    assert r.trader_fill.realized_pnl_usd == raw.quantize(Decimal("0.01"))
    # Investor realized PnL is exactly trader PnL * 0.1.
    assert r.mirror_fills[0].realized_pnl_usd == (raw * Decimal("0.1")).quantize(Decimal("0.01"))


def test_mirror_scaling_is_exact_across_allocations() -> None:
    r = compute_order(
        symbol="MSFT",
        side="buy",
        qty=Decimal("50"),
        desk_account_id="desk",
        desk_starting_equity=Decimal("100000"),
        desk_fills=[],
        mirrors=[("a", Decimal("25000")), ("b", Decimal("100000"))],
    )
    by_acct = {f.account_id: f.qty for f in r.mirror_fills}
    assert by_acct["a"] == Decimal("12.50000000")  # 50 * 0.25
    assert by_acct["b"] == Decimal("50.00000000")  # 50 * 1.0


def test_oversell_is_rejected() -> None:
    with pytest.raises(OversellError):
        compute_order(
            symbol="AAPL",
            side="sell",
            qty=Decimal("5"),
            desk_account_id="desk",
            desk_starting_equity=Decimal("100000"),
            desk_fills=[],
            mirrors=[],
        )


def test_fill_price_override_replaces_the_simulated_mark() -> None:
    """The matching engine passes an explicit fill price (a market-data quote +
    slippage, or a limit price); it must be used for the desk fill AND every
    mirror, instead of the deterministic mark."""
    override = Decimal("123.45")
    assert override != mark_price("AAPL", 0)  # the override is genuinely different
    r = compute_order(
        symbol="AAPL",
        side="buy",
        qty=Decimal("100"),
        desk_account_id="desk",
        desk_starting_equity=Decimal("100000"),
        desk_fills=[],
        mirrors=[("inv1", Decimal("50000"))],
        fill_price=override,
    )
    assert r.fill_price == override
    assert r.trader_fill.price == override
    assert r.mirror_fills[0].price == override
    assert r.mirror_fills[0].qty == Decimal("50.00000000")  # 100 * 0.5


def test_fill_price_override_drives_realized_pnl() -> None:
    """Realized PnL is computed against the supplied fill price, not the mark."""
    desk_fills = [("AAPL", "buy", Decimal("10"), Decimal("100.00"))]
    r = compute_order(
        symbol="AAPL",
        side="sell",
        qty=Decimal("10"),
        desk_account_id="desk",
        desk_starting_equity=Decimal("100000"),
        desk_fills=desk_fills,
        mirrors=[("inv1", Decimal("10000"))],
        fill_price=Decimal("110.00"),
    )
    # 10 * (110 - 100) = 100.00 realized on the desk; mirror scales by 0.1.
    assert r.trader_fill.realized_pnl_usd == Decimal("100.00")
    assert r.mirror_fills[0].realized_pnl_usd == Decimal("10.00")


def test_held_qty_tracks_fifo_position() -> None:
    fills = [
        ("AAPL", "buy", Decimal("100"), Decimal("200")),
        ("AAPL", "sell", Decimal("40"), Decimal("210")),
        ("MSFT", "buy", Decimal("10"), Decimal("400")),
    ]
    assert held_qty(fills, "AAPL") == Decimal("60")
    assert held_qty(fills, "MSFT") == Decimal("10")
    # A symbol the desk never traded has no position.
    assert held_qty(fills, "TSLA") == Decimal("0")
