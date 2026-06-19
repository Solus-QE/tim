"""Tests for the paper market-data client (engine/marketdata/client.py).

The mock backend must be deterministic and frictionless (no creds, market open by
default). The Alpaca Data backend must raise a clear error without credentials,
map upstream failures to MarketDataConnectError, and parse Alpaca's camelCase
snapshot + clock shapes. The parsers are pure, so we exercise them directly.
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from decimal import Decimal

import httpx
import pytest

from engine.config import get_settings
from engine.marketdata import (
    AlpacaDataClient,
    MarketDataConnectError,
    MarketDataUnavailable,
    MockMarketDataClient,
    UnknownSymbolError,
    get_market_data_client,
)
from engine.marketdata import client as md
from engine.marketdata.client import (
    _mock_price,
    _mock_volume,
    _parse_bars,
    _parse_clock,
    _parse_snapshot_obj,
    _parse_snapshots,
)


# -----------------------------------------------------------------------------
# Mock backend
# -----------------------------------------------------------------------------


def test_mock_price_is_deterministic_and_moves() -> None:
    # Pure: identical for the same wall-clock input.
    assert _mock_price("AAPL", 1000.0) == _mock_price("AAPL", 1000.0)
    # Continuous + volatile: the price changes over time (so the curve is dynamic).
    assert _mock_price("AAPL", 1000.0) != _mock_price("AAPL", 100000.0)
    assert _mock_price("AAPL", 0.0) > 0
    assert _mock_price("ZZZZ", 1.0) > 0


def test_mock_bars_are_dynamic_and_evenly_spaced() -> None:
    start = datetime(2024, 1, 2, 14, 30, tzinfo=UTC)
    end = start + timedelta(hours=6)
    series = MockMarketDataClient().get_bars(["AAPL"], "1Hour", start, end)["AAPL"]
    assert len(series) >= 6
    # Evenly spaced by the timeframe.
    assert series[1].t - series[0].t == timedelta(hours=1)
    closes = [b.close for b in series]
    assert all(c > 0 for c in closes)
    assert len(set(closes)) > 1  # actually moves (not flat)


def test_parse_bars() -> None:
    payload = {
        "bars": {
            "AAPL": [
                {"t": "2024-01-02T15:00:00Z", "c": 215.4, "v": 100},
                {"t": "2024-01-02T16:00:00Z", "c": 216.0},
            ]
        }
    }
    out = _parse_bars(payload, ["AAPL"])
    assert len(out["AAPL"]) == 2
    assert out["AAPL"][0].close == Decimal("215.4000")
    assert out["AAPL"][0].t == datetime(2024, 1, 2, 15, 0, tzinfo=UTC)
    # Unknown shapes / symbols -> empty / omitted.
    assert _parse_bars({}, ["AAPL"]) == {}
    assert _parse_bars({"bars": {"AAPL": "nope"}}, ["AAPL"]) == {}


def test_mock_volume_is_large_and_deterministic() -> None:
    assert _mock_volume("AAPL") == _mock_volume("AAPL")
    assert _mock_volume("AAPL") >= Decimal("5000000")


def test_mock_snapshot_and_snapshots() -> None:
    snap = MockMarketDataClient().get_snapshot("aapl")
    assert snap.symbol == "AAPL" and snap.price > 0 and snap.day_volume > 0
    snaps = MockMarketDataClient().get_snapshots(["AAPL", "msft"])
    assert set(snaps) == {"AAPL", "MSFT"}


def test_mock_market_status_default_open_and_toggle(monkeypatch: pytest.MonkeyPatch) -> None:
    get_settings.cache_clear()
    monkeypatch.delenv("PAPER_MOCK_MARKET_OPEN", raising=False)
    try:
        assert MockMarketDataClient().market_status().is_open is True
    finally:
        get_settings.cache_clear()

    get_settings.cache_clear()
    monkeypatch.setenv("PAPER_MOCK_MARKET_OPEN", "false")
    try:
        assert MockMarketDataClient().market_status().is_open is False
    finally:
        get_settings.cache_clear()


# -----------------------------------------------------------------------------
# Pure parsers (no network) - Alpaca camelCase shapes
# -----------------------------------------------------------------------------


def test_parse_snapshot_obj_full() -> None:
    snap = _parse_snapshot_obj(
        {
            "latestTrade": {"p": 215.4},
            "dailyBar": {"o": 210, "h": 216, "l": 209, "c": 214.5, "v": 1_000_000},
            "prevDailyBar": {"c": 210.0},
        },
        "AAPL",
    )
    assert snap is not None
    assert snap.price == Decimal("215.4000")
    assert snap.day_volume == Decimal("1000000")
    assert snap.prev_close == Decimal("210.0000")


def test_parse_snapshot_obj_price_fallbacks() -> None:
    assert _parse_snapshot_obj({"minuteBar": {"c": 100.0}}, "X").price == Decimal("100.0000")
    assert _parse_snapshot_obj({"dailyBar": {"c": 50.25, "v": 10}}, "F").price == Decimal("50.2500")
    # latestQuote midpoint when no trade/bar price.
    mid = _parse_snapshot_obj({"latestQuote": {"bp": 10, "ap": 12}}, "Q")
    assert mid is not None and mid.price == Decimal("11.0000")


@pytest.mark.parametrize(
    "obj",
    [None, "x", {}, {"latestTrade": {"p": 0}}, {"latestTrade": {"p": -1}}, {"foo": 1}],
)
def test_parse_snapshot_obj_none_on_unusable(obj: object) -> None:
    assert _parse_snapshot_obj(obj, "AAPL") is None


def test_parse_snapshots_map_and_wrapper() -> None:
    flat = _parse_snapshots(
        {"AAPL": {"latestTrade": {"p": 1.0}}, "MSFT": {"latestTrade": {"p": 2.0}}},
        ["AAPL", "MSFT"],
    )
    assert set(flat) == {"AAPL", "MSFT"}
    assert flat["MSFT"].price == Decimal("2.0000")

    wrapped = _parse_snapshots({"snapshots": {"AAPL": {"latestTrade": {"p": 3.0}}}}, ["AAPL"])
    assert wrapped["AAPL"].price == Decimal("3.0000")

    # A requested symbol with no usable data is simply omitted.
    assert _parse_snapshots({"AAPL": {}}, ["AAPL"]) == {}


@pytest.mark.parametrize(
    ("payload", "expected"),
    [({"is_open": True}, True), ({"is_open": False}, False), ({}, False), ("nope", False)],
)
def test_parse_clock(payload: object, expected: bool) -> None:
    assert _parse_clock(payload).is_open is expected


# -----------------------------------------------------------------------------
# Factory + HTTP backend
# -----------------------------------------------------------------------------


def test_factory_dispatch(monkeypatch: pytest.MonkeyPatch) -> None:
    get_settings.cache_clear()
    monkeypatch.setenv("PAPER_PRICE_SOURCE", "mock")
    try:
        assert isinstance(get_market_data_client(), MockMarketDataClient)
        assert isinstance(get_market_data_client("alpaca"), AlpacaDataClient)
        with pytest.raises(MarketDataUnavailable, match="Unknown PAPER_PRICE_SOURCE"):
            get_market_data_client("bogus")
    finally:
        get_settings.cache_clear()


def test_http_requires_alpaca_creds(monkeypatch: pytest.MonkeyPatch) -> None:
    get_settings.cache_clear()
    monkeypatch.delenv("ALPACA_API_KEY_ID", raising=False)
    monkeypatch.delenv("ALPACA_API_SECRET_KEY", raising=False)
    try:
        with pytest.raises(MarketDataUnavailable) as exc:
            AlpacaDataClient().get_snapshot("AAPL")
        assert "ALPACA_API_KEY_ID" in str(exc.value)
    finally:
        get_settings.cache_clear()


def test_http_parses_snapshot(monkeypatch: pytest.MonkeyPatch) -> None:
    get_settings.cache_clear()
    monkeypatch.setenv("ALPACA_API_KEY_ID", "PKTEST")
    monkeypatch.setenv("ALPACA_API_SECRET_KEY", "secret")

    def handler(request: httpx.Request) -> httpx.Response:
        assert request.headers.get("APCA-API-KEY-ID") == "PKTEST"
        if request.url.path == "/v2/stocks/snapshots":
            assert request.url.params.get("symbols") == "AAPL"
            return httpx.Response(
                200,
                json={"AAPL": {"latestTrade": {"p": 215.4}, "dailyBar": {"v": 1234567, "c": 214.5}}},
            )
        return httpx.Response(404, json={"message": "unexpected"})

    transport = httpx.MockTransport(handler)
    real = httpx.Client
    monkeypatch.setattr(httpx, "Client", lambda **kw: real(transport=transport, **kw))
    try:
        snap = AlpacaDataClient().get_snapshot("AAPL")
    finally:
        get_settings.cache_clear()

    assert snap.price == Decimal("215.4000")
    assert snap.day_volume == Decimal("1234567")


def test_http_clock_and_cache(monkeypatch: pytest.MonkeyPatch) -> None:
    get_settings.cache_clear()
    monkeypatch.setenv("ALPACA_API_KEY_ID", "PKTEST")
    monkeypatch.setenv("ALPACA_API_SECRET_KEY", "secret")
    md._clock_cache = None  # reset the module-level cache for isolation

    calls = {"n": 0}

    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/v2/clock":
            calls["n"] += 1
            return httpx.Response(200, json={"is_open": True})
        return httpx.Response(404, json={"message": "unexpected"})

    transport = httpx.MockTransport(handler)
    real = httpx.Client
    monkeypatch.setattr(httpx, "Client", lambda **kw: real(transport=transport, **kw))
    try:
        assert AlpacaDataClient().market_status().is_open is True
        # Second call within the TTL is served from cache (no extra HTTP call).
        assert AlpacaDataClient().market_status().is_open is True
        assert calls["n"] == 1
    finally:
        md._clock_cache = None
        get_settings.cache_clear()


def test_http_maps_upstream_error(monkeypatch: pytest.MonkeyPatch) -> None:
    get_settings.cache_clear()
    monkeypatch.setenv("ALPACA_API_KEY_ID", "PKTEST")
    monkeypatch.setenv("ALPACA_API_SECRET_KEY", "secret")

    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(500, json={"message": "boom"})

    transport = httpx.MockTransport(handler)
    real = httpx.Client
    monkeypatch.setattr(httpx, "Client", lambda **kw: real(transport=transport, **kw))
    try:
        with pytest.raises(MarketDataConnectError):
            AlpacaDataClient().get_snapshot("AAPL")
    finally:
        get_settings.cache_clear()


def test_http_unknown_symbol_is_not_a_transport_error(monkeypatch: pytest.MonkeyPatch) -> None:
    """API responds 200 but has no data for the ticker -> UnknownSymbolError (the
    route maps it to a 400 'unknown ticker'), never a transport 502."""
    get_settings.cache_clear()
    monkeypatch.setenv("ALPACA_API_KEY_ID", "PKTEST")
    monkeypatch.setenv("ALPACA_API_SECRET_KEY", "secret")

    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json={})  # no data for the symbol

    transport = httpx.MockTransport(handler)
    real = httpx.Client
    monkeypatch.setattr(httpx, "Client", lambda **kw: real(transport=transport, **kw))
    try:
        with pytest.raises(UnknownSymbolError, match="ZZZZ"):
            AlpacaDataClient().get_snapshot("ZZZZ")
    finally:
        get_settings.cache_clear()
