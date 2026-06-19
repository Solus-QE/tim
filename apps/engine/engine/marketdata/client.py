"""Market-data client for paper desk pricing.

Two backends share one Protocol so the paper matching engine is provider-agnostic:

- `MockMarketDataClient` — deterministic synthetic quotes. Default in dev. Works
  with no credentials or network. Prices move continuously with wall-clock time
  (a layered sine + per-bucket jitter) so the equity curve looks lively, a
  resting limit can cross on a later sweep, and day volume is a large
  deterministic value so the liquidity guardrail behaves.

- `AlpacaDataClient` — talks to the **Alpaca Market Data API** over HTTPS via
  `httpx`. Reuses the existing `ALPACA_API_KEY_ID` / `ALPACA_API_SECRET_KEY`
  (the Data API shares Trading API credentials). READ-ONLY market data only — no
  broker order is ever placed; every paper fill is simulated in-engine and merely
  *priced* from a quote.

Free-tier-friendly: REST (not websockets), **batch** snapshot + bars calls (one
request for many symbols), and short clock/bars caches, to stay under Alpaca's
200 req/min REST limit. 15-minute delayed data is fine for a paper sim.

Endpoints (see docs/alpaca-data-setup.md):
  GET https://data.alpaca.markets/v2/stocks/snapshots?symbols=A,B&feed=iex
  GET https://data.alpaca.markets/v2/stocks/bars?symbols=A,B&timeframe=1Hour&...
  GET https://paper-api.alpaca.markets/v2/clock   (is_open)

Alpaca payloads are camelCase (`latestTrade.p`, `dailyBar.{o,h,l,c,v}`, bars `t`/`c`).
The parsers below are defensive (fall back across fields, drop anything unusable)
and pure, so they are unit-tested without network.
"""

from __future__ import annotations

import hashlib
import math
import threading
import time
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from decimal import Decimal, InvalidOperation
from typing import Literal, Protocol

from engine.config import get_settings

# Equities quote to <= 4dp; DB columns hold 8dp and slippage re-quantizes at fill.
_PRICE_QUANTUM = Decimal("0.0001")
_VOL_QUANTUM = Decimal("1")

# Alpaca bar timeframes we use, mapped to seconds (for the mock + adaptive choice).
_TIMEFRAME_SECONDS: dict[str, int] = {
    "1Min": 60,
    "5Min": 300,
    "15Min": 900,
    "1Hour": 3600,
    "1Day": 86_400,
}


def _timeframe_seconds(timeframe: str) -> int:
    return _TIMEFRAME_SECONDS.get(timeframe, 3600)


@dataclass(frozen=True, slots=True)
class MarketSnapshot:
    symbol: str
    price: Decimal
    day_volume: Decimal
    prev_close: Decimal | None = None


@dataclass(frozen=True, slots=True)
class MarketStatus:
    is_open: bool
    raw: str = ""


@dataclass(frozen=True, slots=True)
class Bar:
    """One OHLC bar reduced to what the equity curve needs: timestamp + close."""

    t: datetime
    close: Decimal


class MarketDataUnavailable(RuntimeError):
    """The requested source can't be served — e.g. PAPER_PRICE_SOURCE=alpaca but
    Alpaca credentials are missing, or an unknown source. Route maps to 503."""


class MarketDataConnectError(RuntimeError):
    """Transient failure talking to the data API (network, timeout, non-2xx).
    Route maps to 502."""


class UnknownSymbolError(ValueError):
    """The data API responded OK but has no data for the symbol — i.e. the ticker
    doesn't exist (or isn't tradable). Distinct from a transport error so the
    route can map it to a 400, not a 502."""

    def __init__(self, symbol: str) -> None:
        super().__init__(f"unknown or untradable ticker: {symbol}")
        self.symbol = symbol


class MarketDataClient(Protocol):
    """All backends implement this. Synchronous — the route layer is sync."""

    def get_snapshot(self, symbol: str) -> MarketSnapshot: ...

    def get_snapshots(self, symbols: list[str]) -> dict[str, MarketSnapshot]: ...

    def market_status(self) -> MarketStatus: ...

    def get_bars(
        self, symbols: list[str], timeframe: str, start: datetime, end: datetime
    ) -> dict[str, list[Bar]]: ...


# =============================================================================
# Mock backend
# =============================================================================

_MOCK_BASE: dict[str, Decimal] = {
    "AAPL": Decimal("215.00"),
    "MSFT": Decimal("438.00"),
    "NVDA": Decimal("125.00"),
    "GOOGL": Decimal("178.00"),
    "AMZN": Decimal("198.00"),
    "META": Decimal("525.00"),
    "TSLA": Decimal("242.00"),
    "AMD": Decimal("142.00"),
    "SPY": Decimal("568.00"),
    "QQQ": Decimal("492.00"),
    "AVGO": Decimal("1700.00"),
    "NFLX": Decimal("680.00"),
}
# Cap a single mock bar series so a pathological range can't explode.
_MOCK_MAX_BARS = 2000


def _mock_base_price(symbol: str) -> Decimal:
    if symbol in _MOCK_BASE:
        return _MOCK_BASE[symbol]
    h = int.from_bytes(hashlib.sha256(symbol.encode("utf-8")).digest()[:4], "big")
    return Decimal(20 + (h % 480))  # stable 20..500


def _mock_phase(symbol: str) -> float:
    """A per-symbol phase so tickers don't all move in lockstep."""
    h = int.from_bytes(hashlib.sha256(f"ph:{symbol}".encode()).digest()[:4], "big")
    return (h / 2**32) * 6.283185


def _mock_price(symbol: str, now_s: float) -> Decimal:
    """Deterministic mock mark for ``symbol`` at wall-clock ``now_s``.

    Continuous in ``now_s`` (smooth at any bar resolution): a slow swing + an
    intraday wobble + per-5-minute deterministic jitter for bar-level texture.
    Pure; never returns a non-positive price. Tuned to be visibly volatile so the
    derived equity curve looks dynamic.
    """
    base = _mock_base_price(symbol)
    ph = _mock_phase(symbol)
    t = now_s / 3600.0  # hours
    swing = math.sin(t / 5.0 + ph) * 0.07  # slow +-7%
    wobble = math.sin(t / 0.6 + ph * 2.0) * 0.025  # intraday +-2.5%
    bucket = int(now_s // 300)  # 5-minute jitter bucket
    digest = hashlib.sha256(f"{symbol}:{bucket}".encode()).digest()
    jitter = (int.from_bytes(digest[:4], "big") / 2**32 - 0.5) * 0.02  # +-1%
    price = (base * (Decimal("1") + Decimal(str(swing + wobble + jitter)))).quantize(_PRICE_QUANTUM)
    return price if price > 0 else base


def _mock_volume(symbol: str) -> Decimal:
    h = int.from_bytes(hashlib.sha256(f"vol:{symbol}".encode()).digest()[:6], "big")
    return Decimal(5_000_000 + (h % 45_000_000))  # 5M..50M shares


def _mock_bars(symbol: str, timeframe: str, start: datetime, end: datetime) -> list[Bar]:
    """Deterministic mock bars at ``timeframe`` intervals across [start, end]."""
    sym = symbol.strip().upper()
    step = timedelta(seconds=_timeframe_seconds(timeframe))
    out: list[Bar] = []
    t = start
    while t <= end and len(out) < _MOCK_MAX_BARS:
        out.append(Bar(t=t, close=_mock_price(sym, t.timestamp())))
        t = t + step
    return out


@dataclass(slots=True)
class MockMarketDataClient:
    """Deterministic synthetic quotes. No credentials, no network."""

    backend: Literal["mock"] = "mock"

    def get_snapshot(self, symbol: str) -> MarketSnapshot:
        sym = symbol.strip().upper()
        now_s = time.time()
        return MarketSnapshot(
            symbol=sym,
            price=_mock_price(sym, now_s),
            day_volume=_mock_volume(sym),
            prev_close=_mock_price(sym, now_s - 86_400),
        )

    def get_snapshots(self, symbols: list[str]) -> dict[str, MarketSnapshot]:
        return {s.strip().upper(): self.get_snapshot(s) for s in symbols}

    def market_status(self) -> MarketStatus:
        is_open = get_settings().paper_mock_market_open
        return MarketStatus(is_open=is_open, raw="open" if is_open else "closed")

    def get_bars(
        self, symbols: list[str], timeframe: str, start: datetime, end: datetime
    ) -> dict[str, list[Bar]]:
        out: dict[str, list[Bar]] = {}
        for s in symbols:
            sym = s.strip().upper()
            if sym and sym not in out:
                out[sym] = _mock_bars(sym, timeframe, start, end)
        return out


# =============================================================================
# Alpaca Market Data backend (REST over HTTPS)
# =============================================================================
#
# Pure parser helpers below are unit-tested without network.


def _dec(value: object) -> Decimal | None:
    if value is None or value == "":
        return None
    try:
        return Decimal(str(value))
    except (InvalidOperation, ValueError, TypeError):
        return None


def _dig(obj: object, *path: str) -> object:
    cur = obj
    for key in path:
        if not isinstance(cur, dict):
            return None
        cur = cur.get(key)
    return cur


def _parse_ts(raw: object) -> datetime | None:
    """RFC3339 -> tz-aware UTC datetime; None on anything unparseable."""
    if isinstance(raw, datetime):
        return raw if raw.tzinfo else raw.replace(tzinfo=UTC)
    if not isinstance(raw, str):
        return None
    text = raw.strip()
    if not text:
        return None
    if text.endswith("Z"):
        text = text[:-1] + "+00:00"
    try:
        d = datetime.fromisoformat(text)
    except ValueError:
        return None
    return d if d.tzinfo else d.replace(tzinfo=UTC)


def _parse_snapshot_obj(obj: object, symbol: str) -> MarketSnapshot | None:
    """Turn one Alpaca snapshot object into a MarketSnapshot.

    Price: latestTrade.p -> minuteBar.c -> dailyBar.c -> latestQuote midpoint.
    Volume: dailyBar.v. prev_close: prevDailyBar.c. Returns None if no usable
    positive price.
    """
    if not isinstance(obj, dict):
        return None

    price = (
        _dec(_dig(obj, "latestTrade", "p"))
        or _dec(_dig(obj, "minuteBar", "c"))
        or _dec(_dig(obj, "dailyBar", "c"))
    )
    if price is None:
        bid = _dec(_dig(obj, "latestQuote", "bp"))
        ask = _dec(_dig(obj, "latestQuote", "ap"))
        if bid is not None and ask is not None and bid > 0 and ask > 0:
            price = ((bid + ask) / Decimal("2")).quantize(_PRICE_QUANTUM)
    if price is None or price <= 0:
        return None

    volume = _dec(_dig(obj, "dailyBar", "v")) or Decimal("0")
    prev_close = _dec(_dig(obj, "prevDailyBar", "c"))

    return MarketSnapshot(
        symbol=symbol.strip().upper(),
        price=price.quantize(_PRICE_QUANTUM),
        day_volume=volume.quantize(_VOL_QUANTUM),
        prev_close=prev_close.quantize(_PRICE_QUANTUM) if prev_close is not None else None,
    )


def _parse_snapshots(payload: object, symbols: list[str]) -> dict[str, MarketSnapshot]:
    """Map an Alpaca multi-snapshot response to MarketSnapshots, keyed by symbol.

    The endpoint returns `{ "AAPL": {...}, ... }`; some variants wrap under a
    `snapshots` key. Symbols with no usable price are omitted.
    """
    root = payload
    if isinstance(payload, dict) and isinstance(payload.get("snapshots"), dict):
        root = payload["snapshots"]
    if not isinstance(root, dict):
        return {}
    out: dict[str, MarketSnapshot] = {}
    for sym in symbols:
        key = sym.strip().upper()
        snap = _parse_snapshot_obj(root.get(key), key)
        if snap is not None:
            out[key] = snap
    return out


def _parse_bars(payload: object, symbols: list[str]) -> dict[str, list[Bar]]:
    """Map an Alpaca bars response `{ "bars": { "AAPL": [{t,c,...}] } }` to Bars."""
    root = _dig(payload, "bars")
    if not isinstance(root, dict):
        return {}
    out: dict[str, list[Bar]] = {}
    for sym in symbols:
        key = sym.strip().upper()
        rows = root.get(key)
        if not isinstance(rows, list):
            continue
        bars: list[Bar] = []
        for r in rows:
            if not isinstance(r, dict):
                continue
            ts = _parse_ts(r.get("t"))
            close = _dec(r.get("c"))
            if ts is None or close is None or close <= 0:
                continue
            bars.append(Bar(t=ts, close=close.quantize(_PRICE_QUANTUM)))
        if bars:
            out[key] = bars
    return out


def _parse_clock(payload: object) -> MarketStatus:
    """Map an Alpaca /v2/clock response to is_open. Unknown shapes -> closed."""
    if isinstance(payload, dict) and isinstance(payload.get("is_open"), bool):
        return MarketStatus(is_open=bool(payload["is_open"]), raw="is_open")
    return MarketStatus(is_open=False, raw="")


# Short caches: the clock and historical bars change slowly (and data is 15-min
# delayed), but they're read on every order / sweep / chart load, so a few
# seconds of caching slashes REST calls and dedups concurrent / multi-user loads.
_CLOCK_TTL_S = 30.0
_BARS_TTL_S = 60.0
_cache_lock = threading.Lock()
_clock_cache: tuple[float, MarketStatus] | None = None
_bars_cache: dict[tuple[tuple[str, ...], str], tuple[float, dict[str, list[Bar]]]] = {}


@dataclass(slots=True)
class AlpacaDataClient:
    """Alpaca Market Data REST client. READ-ONLY. PAPER pricing.

    Pre-flight (see docs/alpaca-data-setup.md):
      1. Use your existing Alpaca keys (ALPACA_API_KEY_ID / ALPACA_API_SECRET_KEY).
      2. Set PAPER_PRICE_SOURCE=alpaca.
    """

    backend: Literal["alpaca"] = "alpaca"

    def _headers(self) -> dict[str, str]:
        settings = get_settings()
        key = (settings.alpaca_api_key_id or "").strip()
        secret = (settings.alpaca_api_secret_key or "").strip()
        if not key or not secret:
            raise MarketDataUnavailable(
                "PAPER_PRICE_SOURCE=alpaca requires ALPACA_API_KEY_ID and "
                "ALPACA_API_SECRET_KEY (the Data API reuses your Alpaca keys). "
                "See docs/alpaca-data-setup.md."
            )
        return {
            "APCA-API-KEY-ID": key,
            "APCA-API-SECRET-KEY": secret,
            "Accept": "application/json",
        }

    def get_snapshots(self, symbols: list[str]) -> dict[str, MarketSnapshot]:
        import httpx  # noqa: PLC0415

        wanted = [s.strip().upper() for s in symbols if s.strip()]
        if not wanted:
            return {}
        settings = get_settings()
        headers = self._headers()
        try:
            with httpx.Client(
                base_url=settings.alpaca_data_base_url.rstrip("/"),
                headers=headers,
                timeout=settings.alpaca_timeout_s,
            ) as http:
                resp = http.get(
                    "/v2/stocks/snapshots",
                    params={"symbols": ",".join(wanted), "feed": settings.alpaca_data_feed},
                )
                resp.raise_for_status()
                payload = resp.json()
        except httpx.HTTPError as e:
            raise MarketDataConnectError(
                f"Could not reach the Alpaca Data API. Details: {e}"
            ) from e
        return _parse_snapshots(payload, wanted)

    def get_snapshot(self, symbol: str) -> MarketSnapshot:
        sym = symbol.strip().upper()
        # The API call succeeded; a missing symbol means an unknown/untradable
        # ticker, not a transport failure -> UnknownSymbolError (route 400).
        snaps = self.get_snapshots([sym])
        snap = snaps.get(sym)
        if snap is None:
            raise UnknownSymbolError(sym)
        return snap

    def market_status(self) -> MarketStatus:
        global _clock_cache
        now = time.monotonic()
        with _cache_lock:
            if _clock_cache is not None and _clock_cache[0] > now:
                return _clock_cache[1]

        import httpx  # noqa: PLC0415

        settings = get_settings()
        headers = self._headers()
        try:
            with httpx.Client(
                base_url=settings.alpaca_paper_base_url.rstrip("/"),
                headers=headers,
                timeout=settings.alpaca_timeout_s,
            ) as http:
                resp = http.get("/v2/clock")
                resp.raise_for_status()
                status = _parse_clock(resp.json())
        except httpx.HTTPError as e:
            raise MarketDataConnectError(
                f"Could not reach the Alpaca market clock. Details: {e}"
            ) from e

        with _cache_lock:
            _clock_cache = (now + _CLOCK_TTL_S, status)
        return status

    def get_bars(
        self, symbols: list[str], timeframe: str, start: datetime, end: datetime
    ) -> dict[str, list[Bar]]:
        import httpx  # noqa: PLC0415

        wanted = [s.strip().upper() for s in symbols if s.strip()]
        if not wanted:
            return {}
        # Cache by (symbols, timeframe) only: within the TTL the 15-min-delayed
        # window barely moves, and this dedups repeated / cross-user loads.
        cache_key = (tuple(sorted(set(wanted))), timeframe)
        now = time.monotonic()
        with _cache_lock:
            cached = _bars_cache.get(cache_key)
            if cached is not None and cached[0] > now:
                return cached[1]

        settings = get_settings()
        headers = self._headers()
        params: dict[str, str | int] = {
            "symbols": ",".join(wanted),
            "timeframe": timeframe,
            "start": start.astimezone(UTC).isoformat(),
            "end": end.astimezone(UTC).isoformat(),
            "feed": settings.alpaca_data_feed,
            "limit": 10_000,
            "sort": "asc",
            "adjustment": "raw",
        }
        merged: dict[str, list] = {}
        try:
            with httpx.Client(
                base_url=settings.alpaca_data_base_url.rstrip("/"),
                headers=headers,
                timeout=settings.alpaca_timeout_s,
            ) as http:
                for _ in range(10):  # bounded pagination
                    resp = http.get("/v2/stocks/bars", params=params)
                    resp.raise_for_status()
                    payload = resp.json()
                    page = payload.get("bars") if isinstance(payload, dict) else None
                    if isinstance(page, dict):
                        for sym, rows in page.items():
                            if isinstance(rows, list):
                                merged.setdefault(sym, []).extend(rows)
                    token = payload.get("next_page_token") if isinstance(payload, dict) else None
                    if not token:
                        break
                    params["page_token"] = token
        except httpx.HTTPError as e:
            raise MarketDataConnectError(
                f"Could not reach the Alpaca bars API. Details: {e}"
            ) from e

        result = _parse_bars({"bars": merged}, wanted)
        with _cache_lock:
            _bars_cache[cache_key] = (now + _BARS_TTL_S, result)
        return result


# =============================================================================
# Factory
# =============================================================================


def get_market_data_client(source_override: str | None = None) -> MarketDataClient:
    """Return the market-data client configured by PAPER_PRICE_SOURCE (or override)."""
    settings = get_settings()
    source = (source_override or settings.paper_price_source).lower().strip()
    if source == "mock":
        return MockMarketDataClient()
    if source == "alpaca":
        return AlpacaDataClient()
    raise MarketDataUnavailable(
        f"Unknown PAPER_PRICE_SOURCE={source!r}. Expected one of: mock, alpaca."
    )
