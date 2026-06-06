"""Tests for the Alpaca client module.

The mock backend has to be (a) deterministic per account, (b) realistic
enough to flow through `build_chain` cleanly, and (c) varied across accounts
so different demo flows look different. The factory has to dispatch on
ALPACA_BACKEND and raise a clear error for unknown backends. The HTTP client
should raise AlpacaBackendUnavailable when the API credentials are missing,
*not* a cryptic error mid-request.

We don't test the HTTP client's network path here — that requires live Alpaca
credentials and is exercised manually per docs/alpaca-setup.md. The fill
parser is pure, so we exercise it directly with sample Alpaca FILL JSON.
"""

from __future__ import annotations

import json
import time
from datetime import UTC, datetime
from decimal import Decimal

import httpx
import pytest

from engine.alpaca import (
    AlpacaBackendUnavailable,
    AlpacaConnectError,
    AlpacaHTTPClient,
    AlpacaOrderError,
    MockAlpacaClient,
    get_alpaca_client,
    get_broker_client,
)
from engine.alpaca.client import (
    _FILL_PAGE_SIZE,
    _MOCK_DEFAULT_ACCOUNT,
    _normalize_alpaca_side,
    _parse_alpaca_time,
    _parse_fill,
    _parse_order,
)
from engine.config import get_settings
from engine.verification import GENESIS_HASH, Trade, TradeSide, build_chain


def test_mock_is_deterministic_per_account() -> None:
    """Same account + same days = byte-identical trade lists."""
    a = MockAlpacaClient().import_executions(account_id="U7777777", days=90)
    b = MockAlpacaClient().import_executions(account_id="U7777777", days=90)

    assert a.account_id == b.account_id
    assert len(a.trades) == len(b.trades)
    for ta, tb in zip(a.trades, b.trades, strict=True):
        assert ta.instrument == tb.instrument
        assert ta.side == tb.side
        assert ta.qty == tb.qty
        assert ta.price == tb.price
        assert ta.alpaca_exec_id == tb.alpaca_exec_id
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
    a = MockAlpacaClient().import_executions(account_id="U1111111", days=90)
    b = MockAlpacaClient().import_executions(account_id="U9999999", days=90)
    # The exec IDs are namespaced by account so they're trivially different.
    # The actual instruments / sides / qtys should diverge too.
    assert [t.instrument for t in a.trades] != [t.instrument for t in b.trades]


def test_mock_default_account_is_stable() -> None:
    a = MockAlpacaClient().import_executions(account_id=None, days=30)
    b = MockAlpacaClient().import_executions(account_id="", days=30)
    # Both fall back to the same default account.
    assert a.account_id == b.account_id == _MOCK_DEFAULT_ACCOUNT
    assert a.account_id == "PA0MOCK001"
    assert len(a.trades) == len(b.trades) > 0


def test_mock_trades_are_well_formed() -> None:
    """Every trade must be acceptable to the hash-chain Trade dataclass."""
    result = MockAlpacaClient().import_executions(account_id="U7777777", days=120)
    assert result.backend == "mock"
    assert len(result.trades) > 0

    for t in result.trades:
        assert t.instrument
        assert t.side in ("buy", "sell")
        assert isinstance(t.qty, Decimal)
        assert t.qty > 0
        assert isinstance(t.price, Decimal)
        assert t.price > 0
        assert t.executed_at.tzinfo is not None  # Trade() rejects naive
        assert t.alpaca_exec_id
        assert t.alpaca_account == result.account_id


def test_mock_trades_are_sorted_by_time() -> None:
    result = MockAlpacaClient().import_executions(account_id="U5555555", days=90)
    timestamps = [t.executed_at for t in result.trades]
    assert timestamps == sorted(timestamps)


def test_mock_trades_build_a_valid_chain() -> None:
    """End-to-end: mock trades flow through build_chain without rejection."""
    result = MockAlpacaClient().import_executions(account_id="U7777777", days=90)
    assert len(result.trades) >= 8

    domain_trades = [
        Trade(
            instrument=t.instrument,
            side=TradeSide(t.side),
            qty=t.qty,
            price=t.price,
            executed_at=t.executed_at,
            alpaca_exec_id=t.alpaca_exec_id,
            alpaca_account=t.alpaca_account,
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
    short = MockAlpacaClient().import_executions(account_id="U7777777", days=30)
    long = MockAlpacaClient().import_executions(account_id="U7777777", days=180)
    # Loose: longer window should produce more trades, but the exact ratio
    # depends on RNG. Just assert the ordering.
    assert len(long.trades) > len(short.trades)


def test_mock_days_clamp() -> None:
    """Pathological inputs should be clamped, not crash."""
    huge = MockAlpacaClient().import_executions(account_id="U7", days=999_999)
    assert len(huge.trades) > 0


# -----------------------------------------------------------------------------
# Factory dispatch
# -----------------------------------------------------------------------------


def test_factory_returns_mock_by_default(monkeypatch: pytest.MonkeyPatch) -> None:
    # Clear the lru_cache so settings re-read env.
    get_settings.cache_clear()
    monkeypatch.delenv("ALPACA_BACKEND", raising=False)
    client = get_alpaca_client()
    assert isinstance(client, MockAlpacaClient)
    assert client.backend == "mock"


def test_factory_dispatches_on_env(monkeypatch: pytest.MonkeyPatch) -> None:
    get_settings.cache_clear()
    monkeypatch.setenv("ALPACA_BACKEND", "paper")
    try:
        client = get_alpaca_client()
        assert isinstance(client, AlpacaHTTPClient)
        assert client.backend == "paper"
    finally:
        get_settings.cache_clear()


def test_factory_dispatches_live(monkeypatch: pytest.MonkeyPatch) -> None:
    get_settings.cache_clear()
    monkeypatch.setenv("ALPACA_BACKEND", "live")
    try:
        client = get_alpaca_client()
        assert isinstance(client, AlpacaHTTPClient)
        assert client.backend == "live"
    finally:
        get_settings.cache_clear()


def test_factory_override_wins(monkeypatch: pytest.MonkeyPatch) -> None:
    get_settings.cache_clear()
    monkeypatch.setenv("ALPACA_BACKEND", "paper")
    try:
        client = get_alpaca_client(backend_override="mock")
        assert isinstance(client, MockAlpacaClient)
    finally:
        get_settings.cache_clear()


def test_factory_rejects_unknown_backend(monkeypatch: pytest.MonkeyPatch) -> None:
    """The factory's own unknown-backend guard, defense in depth. An invalid
    backend coming from the *environment* is now caught earlier — at config boot
    (see test_config_guards.test_invalid_alpaca_backend_raises_at_boot) —
    because get_alpaca_client() calls get_settings() first. So the factory guard
    is reached only via an explicit override; exercise it that way."""
    get_settings.cache_clear()
    monkeypatch.setenv("ALPACA_BACKEND", "mock")  # valid env so get_settings() passes
    try:
        with pytest.raises(AlpacaBackendUnavailable, match="Unknown ALPACA_BACKEND"):
            get_alpaca_client(backend_override="bogus")
    finally:
        get_settings.cache_clear()


def test_broker_client_seam_is_not_built_prelicense() -> None:
    """Transition B guardrail: the licensed managed-SMA money path (Alpaca
    Broker API) is the ONLY route to real per-investor execution, and it must
    not exist pre-license. `get_broker_client()` is the explicit, greppable seam
    — calling it has to hard-fail with NotImplementedError, never silently
    return a half-built client. If someone wires the Broker path, this test is
    the deliberate place that breaks, forcing a conscious removal alongside the
    real implementation (and its compliance gate)."""
    with pytest.raises(NotImplementedError, match="not built pre-license"):
        get_broker_client()


# -----------------------------------------------------------------------------
# HTTP backend graceful degradation (no credentials)
# -----------------------------------------------------------------------------


@pytest.mark.parametrize("backend", ["paper", "live"])
def test_http_raises_clear_error_without_creds(
    backend: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    """If the API credentials are missing, the HTTP client must raise a
    helpful AlpacaBackendUnavailable before any network call — pointing the
    user at the key env vars + docs. This is the user's first error when they
    flip the backend without setup."""
    get_settings.cache_clear()
    monkeypatch.delenv("ALPACA_API_KEY_ID", raising=False)
    monkeypatch.delenv("ALPACA_API_SECRET_KEY", raising=False)
    try:
        client = AlpacaHTTPClient(backend)  # type: ignore[arg-type]
        with pytest.raises(AlpacaBackendUnavailable) as exc:
            client.import_executions(account_id=None, days=30)
        msg = str(exc.value)
        assert "ALPACA_API_KEY_ID" in msg
        assert "ALPACA_API_SECRET_KEY" in msg
        assert "alpaca-setup" in msg
    finally:
        get_settings.cache_clear()


# -----------------------------------------------------------------------------
# Pure fill parser (no network)
# -----------------------------------------------------------------------------


def _fill(**overrides: object) -> dict:
    """A well-formed Alpaca FILL activity dict, with optional field overrides."""
    base: dict = {
        "id": "20240102000000000::abc-123",
        "activity_type": "FILL",
        "transaction_time": "2024-01-02T15:30:00Z",
        "type": "fill",
        "price": "215.40",
        "qty": "10",
        "side": "buy",
        "symbol": "AAPL",
        "order_id": "order-xyz",
    }
    base.update(overrides)
    return base


def test_parse_fill_maps_a_clean_buy() -> None:
    trade = _parse_fill(_fill(), account="PA123")
    assert trade is not None
    assert trade.instrument == "AAPL"  # symbol -> instrument
    assert trade.side == "buy"
    assert trade.qty == Decimal("10")
    assert isinstance(trade.qty, Decimal)
    assert trade.price == Decimal("215.40")
    assert isinstance(trade.price, Decimal)
    assert trade.alpaca_exec_id == "20240102000000000::abc-123"
    assert trade.alpaca_account == "PA123"
    # tz-aware UTC
    assert trade.executed_at.tzinfo is not None
    assert trade.executed_at == datetime(2024, 1, 2, 15, 30, 0, tzinfo=UTC)


def test_parse_fill_folds_sell_short_into_sell() -> None:
    trade = _parse_fill(_fill(side="sell_short", qty="5", price="100.00"), account="PA1")
    assert trade is not None
    assert trade.side == "sell"
    assert trade.qty == Decimal("5")


def test_parse_fill_handles_plain_sell() -> None:
    trade = _parse_fill(_fill(side="sell"), account="PA1")
    assert trade is not None
    assert trade.side == "sell"


@pytest.mark.parametrize(
    "bad",
    [
        {"symbol": None},
        {"symbol": ""},
        {"side": "transfer"},
        {"qty": "0"},
        {"qty": "-3"},
        {"price": "0"},
        {"price": "-1"},
        {"qty": "not-a-number"},
        {"price": "garbage"},
        {"transaction_time": "nonsense"},
        {"transaction_time": ""},
        {"id": None, "order_id": None},
    ],
)
def test_parse_fill_drops_malformed_rows(bad: dict) -> None:
    """Anything we can't faithfully map is dropped (returns None), not raised."""
    assert _parse_fill(_fill(**bad), account="PA1") is None


def test_parse_fill_falls_back_to_order_id() -> None:
    """When `id` is absent, the order_id carries provenance."""
    trade = _parse_fill(_fill(id=None, order_id="order-fallback"), account="PA1")
    assert trade is not None
    assert trade.alpaca_exec_id == "order-fallback"


def test_parse_alpaca_time_normalizes_offsets() -> None:
    # 'Z' suffix.
    assert _parse_alpaca_time("2024-01-02T15:30:00Z") == datetime(
        2024, 1, 2, 15, 30, 0, tzinfo=UTC
    )
    # Numeric offset converts to UTC.
    assert _parse_alpaca_time("2024-01-02T10:30:00-05:00") == datetime(
        2024, 1, 2, 15, 30, 0, tzinfo=UTC
    )
    # Junk returns None.
    assert _parse_alpaca_time("not a time") is None
    assert _parse_alpaca_time(None) is None


def test_normalize_alpaca_side() -> None:
    assert _normalize_alpaca_side("buy") == "buy"
    assert _normalize_alpaca_side("BUY") == "buy"
    assert _normalize_alpaca_side("sell") == "sell"
    assert _normalize_alpaca_side("sell_short") == "sell"
    assert _normalize_alpaca_side("hold") is None
    assert _normalize_alpaca_side(None) is None


# -----------------------------------------------------------------------------
# HTTP backend network path (mocked transport — no live Alpaca)
# -----------------------------------------------------------------------------
#
# The fill parser is exercised purely above. These cover the one remaining
# non-trivial path: the paginated GET loop and how upstream failures surface.
# We inject an httpx.MockTransport so no real network is touched. The client
# imports httpx lazily and constructs `httpx.Client(base_url=, headers=,
# timeout=)`, so patching httpx.Client to add our transport leaves its own
# kwargs intact.


def _http_fill(i: int) -> dict:
    """A FILL activity with a strictly-increasing transaction_time (so chain
    order is well-defined) and a unique id (the pagination cursor)."""
    return {
        "id": f"fill-{i:04d}",
        "activity_type": "FILL",
        "transaction_time": f"2024-02-{(i // 24) + 1:02d}T{i % 24:02d}:00:00Z",
        "type": "fill",
        "price": "100.00",
        "qty": "1",
        "side": "buy" if i % 2 == 0 else "sell",
        "symbol": "AAPL",
        "order_id": f"order-{i}",
    }


def test_http_paginates_and_resolves_account(monkeypatch: pytest.MonkeyPatch) -> None:
    """Two-page FILL feed: a full first page advances the cursor, a short
    second page terminates the loop. The account number comes from GET
    /v2/account when no override is supplied, and trades come back sorted."""
    get_settings.cache_clear()
    monkeypatch.setenv("ALPACA_API_KEY_ID", "PKTEST")
    monkeypatch.setenv("ALPACA_API_SECRET_KEY", "secret")

    second_page = 5
    requests: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        requests.append(request)
        if request.url.path == "/v2/account":
            return httpx.Response(200, json={"account_number": "PA9TEST"})
        if request.url.path == "/v2/account/activities/FILL":
            if request.url.params.get("page_token") is None:
                fills = [_http_fill(i) for i in range(_FILL_PAGE_SIZE)]
            else:
                fills = [_http_fill(_FILL_PAGE_SIZE + i) for i in range(second_page)]
            return httpx.Response(200, json=fills)
        return httpx.Response(404, json={"message": "unexpected path"})

    transport = httpx.MockTransport(handler)
    real_client_cls = httpx.Client
    monkeypatch.setattr(
        httpx, "Client", lambda **kw: real_client_cls(transport=transport, **kw)
    )
    try:
        result = AlpacaHTTPClient("paper").import_executions(account_id=None, days=30)
    finally:
        get_settings.cache_clear()

    assert result.backend == "paper"
    # Account number resolved from GET /v2/account when no override is given.
    assert result.account_id == "PA9TEST"
    # Both pages accumulated.
    assert len(result.trades) == _FILL_PAGE_SIZE + second_page
    assert all(t.alpaca_account == "PA9TEST" for t in result.trades)
    # Returned sorted by executed_at.
    times = [t.executed_at for t in result.trades]
    assert times == sorted(times)

    # The second FILL page carried the last id of the first page as its cursor.
    fill_calls = [r for r in requests if r.url.path == "/v2/account/activities/FILL"]
    assert len(fill_calls) == 2
    assert fill_calls[0].url.params.get("page_token") is None
    assert fill_calls[1].url.params.get("page_token") == f"fill-{_FILL_PAGE_SIZE - 1:04d}"


def test_http_maps_upstream_error_to_connect_error(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """A non-2xx from Alpaca surfaces as AlpacaConnectError (the route maps it
    to a 502), never a raw httpx error leaking out of the client."""
    get_settings.cache_clear()
    monkeypatch.setenv("ALPACA_API_KEY_ID", "PKTEST")
    monkeypatch.setenv("ALPACA_API_SECRET_KEY", "secret")

    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(401, json={"message": "unauthorized"})

    transport = httpx.MockTransport(handler)
    real_client_cls = httpx.Client
    monkeypatch.setattr(
        httpx, "Client", lambda **kw: real_client_cls(transport=transport, **kw)
    )
    try:
        with pytest.raises(AlpacaConnectError):
            AlpacaHTTPClient("paper").import_executions(account_id=None, days=30)
    finally:
        get_settings.cache_clear()


# -----------------------------------------------------------------------------
# Pure order-status parser (no network)
# -----------------------------------------------------------------------------


def test_parse_order_extracts_fields() -> None:
    parsed = _parse_order(
        {
            "id": "ord-1",
            "status": "FILLED",
            "filled_qty": "10",
            "filled_avg_price": "215.40",
        }
    )
    assert parsed == ("ord-1", "filled", Decimal("10"), Decimal("215.40"))


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ({"id": "o", "status": "new"}, ("o", "new", Decimal("0"), Decimal("0"))),
        (
            {"id": "o", "status": "new", "filled_qty": None, "filled_avg_price": ""},
            ("o", "new", Decimal("0"), Decimal("0")),
        ),
        (
            {"id": "o", "status": "new", "filled_qty": "junk", "filled_avg_price": "x"},
            ("o", "new", Decimal("0"), Decimal("0")),
        ),
    ],
)
def test_parse_order_tolerates_missing_fill_fields(raw: dict, expected: tuple) -> None:
    assert _parse_order(raw) == expected


@pytest.mark.parametrize("raw", [None, {}, {"id": "o"}, {"status": "new"}, "nope"])
def test_parse_order_rejects_unusable(raw: object) -> None:
    assert _parse_order(raw) is None


# -----------------------------------------------------------------------------
# Paper order placement (mocked transport — no live Alpaca). PAPER ONLY.
# -----------------------------------------------------------------------------


def _order(**overrides: object) -> dict:
    """A well-formed Alpaca order dict, with optional field overrides."""
    base: dict = {
        "id": "ord-1",
        "status": "filled",
        "symbol": "AAPL",
        "side": "buy",
        "qty": "10",
        "filled_qty": "10",
        "filled_avg_price": "215.40",
    }
    base.update(overrides)
    return base


def _mock_httpx(monkeypatch: pytest.MonkeyPatch, handler) -> None:
    """Route httpx.Client through a MockTransport + no-op sleep so the poll loop
    runs instantly and no real network is touched."""
    transport = httpx.MockTransport(handler)
    real_client_cls = httpx.Client
    monkeypatch.setattr(
        httpx, "Client", lambda **kw: real_client_cls(transport=transport, **kw)
    )
    monkeypatch.setattr(time, "sleep", lambda *_a, **_k: None)


def test_place_paper_order_immediate_fill(monkeypatch: pytest.MonkeyPatch) -> None:
    """A market order that fills on the POST response: we read filled_qty /
    filled_avg_price and never need to poll. Also pins the order body shape."""
    get_settings.cache_clear()
    monkeypatch.setenv("ALPACA_API_KEY_ID", "PKTEST")
    monkeypatch.setenv("ALPACA_API_SECRET_KEY", "secret")

    posted: list[dict] = []

    def handler(request: httpx.Request) -> httpx.Response:
        if request.method == "POST" and request.url.path == "/v2/orders":
            posted.append(json.loads(request.content))
            return httpx.Response(200, json=_order())
        return httpx.Response(404, json={"message": "unexpected"})

    _mock_httpx(monkeypatch, handler)
    try:
        fill = AlpacaHTTPClient("paper").place_paper_order(
            symbol="AAPL", side="buy", qty=Decimal("10")
        )
    finally:
        get_settings.cache_clear()

    assert fill.order_id == "ord-1"
    assert fill.filled_qty == Decimal("10.00000000")
    assert fill.filled_avg_price == Decimal("215.40000000")
    # Market day order on the requested symbol/side/qty.
    assert posted[0] == {
        "symbol": "AAPL",
        "qty": "10",
        "side": "buy",
        "type": "market",
        "time_in_force": "day",
    }


def test_place_paper_order_polls_until_filled(monkeypatch: pytest.MonkeyPatch) -> None:
    """POST returns an unfilled 'accepted'; we poll GET /v2/orders/{id} until it
    flips to 'filled', then return the realized fill."""
    get_settings.cache_clear()
    monkeypatch.setenv("ALPACA_API_KEY_ID", "PKTEST")
    monkeypatch.setenv("ALPACA_API_SECRET_KEY", "secret")

    gets = {"n": 0}

    def handler(request: httpx.Request) -> httpx.Response:
        if request.method == "POST":
            return httpx.Response(
                200, json=_order(status="accepted", filled_qty="0", filled_avg_price=None)
            )
        if request.method == "GET" and request.url.path == "/v2/orders/ord-1":
            gets["n"] += 1
            if gets["n"] < 2:
                return httpx.Response(
                    200, json=_order(status="new", filled_qty="0", filled_avg_price=None)
                )
            return httpx.Response(200, json=_order(status="filled"))
        return httpx.Response(404, json={"message": "unexpected"})

    _mock_httpx(monkeypatch, handler)
    try:
        fill = AlpacaHTTPClient("paper").place_paper_order(
            symbol="AAPL", side="buy", qty=Decimal("10")
        )
    finally:
        get_settings.cache_clear()

    assert gets["n"] >= 2
    assert fill.filled_avg_price == Decimal("215.40000000")


def test_place_paper_order_refused_on_live_backend(monkeypatch: pytest.MonkeyPatch) -> None:
    """Defense in depth: the live backend never places orders — the guard fires
    before any credential read or network call."""
    get_settings.cache_clear()
    monkeypatch.setenv("ALPACA_API_KEY_ID", "PKTEST")
    monkeypatch.setenv("ALPACA_API_SECRET_KEY", "secret")
    try:
        with pytest.raises(AlpacaBackendUnavailable, match="paper order placement"):
            AlpacaHTTPClient("live").place_paper_order(
                symbol="AAPL", side="buy", qty=Decimal("1")
            )
    finally:
        get_settings.cache_clear()


def test_place_paper_order_requires_creds(monkeypatch: pytest.MonkeyPatch) -> None:
    get_settings.cache_clear()
    monkeypatch.delenv("ALPACA_API_KEY_ID", raising=False)
    monkeypatch.delenv("ALPACA_API_SECRET_KEY", raising=False)
    try:
        with pytest.raises(AlpacaBackendUnavailable) as exc:
            AlpacaHTTPClient("paper").place_paper_order(
                symbol="AAPL", side="buy", qty=Decimal("1")
            )
        assert "ALPACA_API_KEY_ID" in str(exc.value)
    finally:
        get_settings.cache_clear()


def test_place_paper_order_rejected_raises_order_error(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    get_settings.cache_clear()
    monkeypatch.setenv("ALPACA_API_KEY_ID", "PKTEST")
    monkeypatch.setenv("ALPACA_API_SECRET_KEY", "secret")

    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200, json=_order(status="rejected", filled_qty="0", filled_avg_price=None)
        )

    _mock_httpx(monkeypatch, handler)
    try:
        with pytest.raises(AlpacaOrderError, match="did not fill"):
            AlpacaHTTPClient("paper").place_paper_order(
                symbol="AAPL", side="buy", qty=Decimal("1")
            )
    finally:
        get_settings.cache_clear()


def test_place_paper_order_never_fills_times_out(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """A market order placed off-hours stays 'new' forever; we bound the wait
    and raise a clear AlpacaOrderError rather than hanging."""
    get_settings.cache_clear()
    monkeypatch.setenv("ALPACA_API_KEY_ID", "PKTEST")
    monkeypatch.setenv("ALPACA_API_SECRET_KEY", "secret")
    monkeypatch.setenv("ALPACA_ORDER_FILL_WAIT_S", "0.2")
    monkeypatch.setenv("ALPACA_ORDER_POLL_INTERVAL_S", "0.05")

    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200, json=_order(status="new", filled_qty="0", filled_avg_price=None)
        )

    _mock_httpx(monkeypatch, handler)
    try:
        with pytest.raises(AlpacaOrderError, match="did not fill"):
            AlpacaHTTPClient("paper").place_paper_order(
                symbol="AAPL", side="buy", qty=Decimal("1")
            )
    finally:
        get_settings.cache_clear()


def test_place_paper_order_maps_http_error(monkeypatch: pytest.MonkeyPatch) -> None:
    get_settings.cache_clear()
    monkeypatch.setenv("ALPACA_API_KEY_ID", "PKTEST")
    monkeypatch.setenv("ALPACA_API_SECRET_KEY", "secret")

    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(403, json={"message": "forbidden"})

    _mock_httpx(monkeypatch, handler)
    try:
        with pytest.raises(AlpacaConnectError):
            AlpacaHTTPClient("paper").place_paper_order(
                symbol="AAPL", side="buy", qty=Decimal("1")
            )
    finally:
        get_settings.cache_clear()
