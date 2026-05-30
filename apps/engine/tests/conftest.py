"""Pytest configuration shared across the engine test suite."""

from __future__ import annotations

from datetime import datetime, timezone
from decimal import Decimal

import pytest

from engine.verification import Trade, TradeSide


@pytest.fixture
def sample_trade() -> Trade:
    return Trade(
        instrument="AAPL",
        side=TradeSide.BUY,
        qty=Decimal("10"),
        price=Decimal("210.50"),
        executed_at=datetime(2026, 1, 15, 14, 30, 0, tzinfo=timezone.utc),
        alpaca_exec_id="exec_123",
        alpaca_account="U1234567",
    )


@pytest.fixture
def sample_trades() -> list[Trade]:
    """A small handcrafted chain that's easy to reason about in tests."""
    return [
        Trade(
            instrument="AAPL",
            side=TradeSide.BUY,
            qty=Decimal("10"),
            price=Decimal("210.00"),
            executed_at=datetime(2026, 1, 1, 14, 30, 0, tzinfo=timezone.utc),
            alpaca_exec_id="e1",
            alpaca_account="U1",
        ),
        Trade(
            instrument="AAPL",
            side=TradeSide.SELL,
            qty=Decimal("10"),
            price=Decimal("215.00"),
            executed_at=datetime(2026, 1, 8, 15, 0, 0, tzinfo=timezone.utc),
            alpaca_exec_id="e2",
            alpaca_account="U1",
        ),
        Trade(
            instrument="MSFT",
            side=TradeSide.BUY,
            qty=Decimal("5"),
            price=Decimal("440.00"),
            executed_at=datetime(2026, 1, 10, 13, 0, 0, tzinfo=timezone.utc),
            alpaca_exec_id="e3",
            alpaca_account="U1",
        ),
    ]
