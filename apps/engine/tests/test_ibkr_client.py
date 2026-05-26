"""Tests for the IBKR client module.

The mock backend has to be (a) deterministic per account, (b) realistic
enough to flow through `build_chain` cleanly, and (c) varied across accounts
so different demo flows look different. The factory has to dispatch on
IBKR_BACKEND and raise a clear error for unknown backends. The sandbox
client should raise IBKRBackendUnavailable when `ib_async` is missing,
*not* a cryptic ImportError leak.

We don't test the sandbox client's network path here — that requires a
running TWS instance and is exercised manually per docs/ibkr-setup.md.
"""

from __future__ import annotations

import sys
from decimal import Decimal

import pytest

from engine.config import get_settings
from engine.ibkr import (
    IBKRBackendUnavailable,
    MockIBKRClient,
    SandboxIBKRClient,
    get_ibkr_client,
)
from engine.verification import GENESIS_HASH, Trade, TradeSide, build_chain


def test_mock_is_deterministic_per_account() -> None:
    """Same account + same days = byte-identical trade lists."""
    a = MockIBKRClient().import_executions(account_id="U7777777", days=90)
    b = MockIBKRClient().import_executions(account_id="U7777777", days=90)

    assert a.account_id == b.account_id
    assert len(a.trades) == len(b.trades)
    for ta, tb in zip(a.trades, b.trades, strict=True):
        assert ta.instrument == tb.instrument
        assert ta.side == tb.side
        assert ta.qty == tb.qty
        assert ta.price == tb.price
        assert ta.ibkr_exec_id == tb.ibkr_exec_id
        # `executed_at` may shift by hours depending on the wall-clock date
        # the test runs on (we anchor to today's 21:00 UTC), but the wallclock
        # *offsets* across trades must be identical.
        # Compare relative deltas to the first trade in each list.
        if ta is a.trades[0]:
            continue
        delta_a = ta.executed_at - a.trades[0].executed_at
        delta_b = tb.executed_at - b.trades[0].executed_at
        assert delta_a == delta_b


def test_mock_varies_across_accounts() -> None:
    """Different account IDs should produce different histories."""
    a = MockIBKRClient().import_executions(account_id="U1111111", days=90)
    b = MockIBKRClient().import_executions(account_id="U9999999", days=90)
    # The exec IDs are namespaced by account so they're trivially different.
    # The actual instruments / sides / qtys should diverge too.
    assert [t.instrument for t in a.trades] != [t.instrument for t in b.trades]


def test_mock_default_account_is_stable() -> None:
    a = MockIBKRClient().import_executions(account_id=None, days=30)
    b = MockIBKRClient().import_executions(account_id="", days=30)
    # Both fall back to the same default account.
    assert a.account_id == b.account_id == "DU0000001-mock"
    assert len(a.trades) == len(b.trades) > 0


def test_mock_trades_are_well_formed() -> None:
    """Every trade must be acceptable to the hash-chain Trade dataclass."""
    result = MockIBKRClient().import_executions(account_id="U7777777", days=120)
    assert result.backend == "mock"
    assert len(result.trades) > 0

    for t in result.trades:
        assert t.instrument
        assert t.side in ("buy", "sell")
        assert isinstance(t.qty, Decimal) and t.qty > 0
        assert isinstance(t.price, Decimal) and t.price > 0
        assert t.executed_at.tzinfo is not None  # Trade() rejects naive
        assert t.ibkr_exec_id
        assert t.ibkr_account == result.account_id


def test_mock_trades_are_sorted_by_time() -> None:
    result = MockIBKRClient().import_executions(account_id="U5555555", days=90)
    timestamps = [t.executed_at for t in result.trades]
    assert timestamps == sorted(timestamps)


def test_mock_trades_build_a_valid_chain() -> None:
    """End-to-end: mock trades flow through build_chain without rejection."""
    result = MockIBKRClient().import_executions(account_id="U7777777", days=90)
    assert len(result.trades) >= 8

    domain_trades = [
        Trade(
            instrument=t.instrument,
            side=TradeSide(t.side),
            qty=t.qty,
            price=t.price,
            executed_at=t.executed_at,
            ibkr_exec_id=t.ibkr_exec_id,
            ibkr_account=t.ibkr_account,
        )
        for t in result.trades
    ]

    chain = build_chain(domain_trades, prev_root=GENESIS_HASH)
    assert chain.length == len(domain_trades)
    assert len(chain.root) == 64  # SHA-256 hex
    # Re-running build_chain on the same inputs should produce the same root.
    again = build_chain(domain_trades, prev_root=GENESIS_HASH)
    assert again.root == chain.root


def test_mock_days_argument_scales_trade_count() -> None:
    short = MockIBKRClient().import_executions(account_id="U7777777", days=30)
    long = MockIBKRClient().import_executions(account_id="U7777777", days=180)
    # Loose: longer window should produce more trades, but the exact ratio
    # depends on RNG. Just assert the ordering.
    assert len(long.trades) > len(short.trades)


def test_mock_days_clamp() -> None:
    """Pathological inputs should be clamped, not crash."""
    huge = MockIBKRClient().import_executions(account_id="U7", days=999_999)
    assert len(huge.trades) > 0


# -----------------------------------------------------------------------------
# Factory dispatch
# -----------------------------------------------------------------------------


def test_factory_returns_mock_by_default(monkeypatch: pytest.MonkeyPatch) -> None:
    # Clear the lru_cache so settings re-read env.
    get_settings.cache_clear()
    monkeypatch.delenv("IBKR_BACKEND", raising=False)
    client = get_ibkr_client()
    assert isinstance(client, MockIBKRClient)
    assert client.backend == "mock"


def test_factory_dispatches_on_env(monkeypatch: pytest.MonkeyPatch) -> None:
    get_settings.cache_clear()
    monkeypatch.setenv("IBKR_BACKEND", "sandbox")
    try:
        client = get_ibkr_client()
        assert isinstance(client, SandboxIBKRClient)
    finally:
        get_settings.cache_clear()


def test_factory_override_wins(monkeypatch: pytest.MonkeyPatch) -> None:
    get_settings.cache_clear()
    monkeypatch.setenv("IBKR_BACKEND", "sandbox")
    try:
        client = get_ibkr_client(backend_override="mock")
        assert isinstance(client, MockIBKRClient)
    finally:
        get_settings.cache_clear()


def test_factory_rejects_unknown_backend(monkeypatch: pytest.MonkeyPatch) -> None:
    get_settings.cache_clear()
    monkeypatch.setenv("IBKR_BACKEND", "bogus")
    try:
        with pytest.raises(IBKRBackendUnavailable, match="Unknown IBKR_BACKEND"):
            get_ibkr_client()
    finally:
        get_settings.cache_clear()


# -----------------------------------------------------------------------------
# Sandbox graceful degradation
# -----------------------------------------------------------------------------


def test_sandbox_raises_clear_error_when_ib_async_missing(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """If `ib_async` isn't installed, the sandbox client must raise a
    helpful IBKRBackendUnavailable — not a raw ImportError. This is the
    user's first error when they flip the backend without setup, so the
    message has to point them at the install command + docs."""
    # Force the lazy import to fail by removing the module from sys.modules
    # and shadowing it with a fake one that raises on import.
    monkeypatch.setitem(sys.modules, "ib_async", None)
    client = SandboxIBKRClient()
    with pytest.raises(IBKRBackendUnavailable) as exc:
        client.import_executions(account_id=None, days=30)
    msg = str(exc.value)
    assert "ib_async" in msg
    assert "uv add" in msg
    assert "ibkr-setup" in msg
