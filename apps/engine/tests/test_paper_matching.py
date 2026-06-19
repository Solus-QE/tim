"""Tests for the paper matching engine (engine/paper/matching.py).

Pure, no DB. Pins the market mechanics: randomized-but-deterministic slippage in
the configured band and the right direction, the liquidity guardrail, the limit
trigger rule, and cash derivation.
"""

from __future__ import annotations

from collections.abc import Iterator
from decimal import Decimal

import pytest

from engine.config import get_settings
from engine.paper.matching import (
    InsufficientFundsError,
    LiquidityError,
    apply_slippage,
    check_liquidity,
    derive_cash,
    limit_triggered,
)


@pytest.fixture(autouse=True)
def _pin_settings(monkeypatch: pytest.MonkeyPatch) -> Iterator[None]:
    get_settings.cache_clear()
    monkeypatch.setenv("PAPER_SLIPPAGE_MIN_BPS", "1")
    monkeypatch.setenv("PAPER_SLIPPAGE_MAX_BPS", "5")
    monkeypatch.setenv("PAPER_MAX_VOLUME_SHARE", "0.01")
    yield
    get_settings.cache_clear()


def test_slippage_is_deterministic() -> None:
    a = apply_slippage(Decimal("100"), "buy", symbol="AAPL", qty=Decimal("10"))
    b = apply_slippage(Decimal("100"), "buy", symbol="AAPL", qty=Decimal("10"))
    assert a == b


def test_slippage_direction_and_bounds() -> None:
    price = Decimal("100")
    buy = apply_slippage(price, "buy", symbol="AAPL", qty=Decimal("10"))
    sell = apply_slippage(price, "sell", symbol="AAPL", qty=Decimal("10"))
    # Market friction: buys fill higher, sells lower.
    assert buy >= price
    assert sell <= price
    # Within the 1-5 bps band.
    assert price * Decimal("1.0001") <= buy <= price * Decimal("1.0005")
    assert price * Decimal("0.9995") <= sell <= price * Decimal("0.9999")
    assert buy > 0 and sell > 0


def test_liquidity_passes_under_cap_and_blocks_over() -> None:
    # 1% of 1,000,000 = 10,000 share cap.
    check_liquidity(Decimal("9999"), Decimal("1000000"))  # ok, no raise
    with pytest.raises(LiquidityError):
        check_liquidity(Decimal("10001"), Decimal("1000000"))


def test_liquidity_noop_without_volume() -> None:
    # No volume data (mock fallback / thin feed) must not block.
    check_liquidity(Decimal("10000000"), Decimal("0"))


@pytest.mark.parametrize(
    ("side", "limit", "quote", "expected"),
    [
        ("buy", Decimal("100"), Decimal("99"), True),
        ("buy", Decimal("100"), Decimal("100"), True),
        ("buy", Decimal("100"), Decimal("101"), False),
        ("sell", Decimal("100"), Decimal("101"), True),
        ("sell", Decimal("100"), Decimal("100"), True),
        ("sell", Decimal("100"), Decimal("99"), False),
    ],
)
def test_limit_triggered(side: str, limit: Decimal, quote: Decimal, expected: bool) -> None:
    assert limit_triggered(side, limit, quote) is expected


def test_derive_cash() -> None:
    fills = [
        ("AAPL", "buy", Decimal("10"), Decimal("100")),
        ("AAPL", "sell", Decimal("4"), Decimal("110")),
    ]
    # 100000 - (10 * 100) + (4 * 110) = 99440
    assert derive_cash(Decimal("100000"), fills) == Decimal("99440")


def test_insufficient_funds_error_message() -> None:
    e = InsufficientFundsError(Decimal("100"), Decimal("50"))
    assert "100" in str(e)
    assert "50" in str(e)
