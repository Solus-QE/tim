"""Alpaca client implementations.

Two real backends share one Protocol so the route handler is backend-agnostic:

- `MockAlpacaClient` — deterministic synthetic trades. Default in dev. Works
  without any Alpaca credentials or network access. The data it returns is
  intentionally shaped exactly like what a real Alpaca fill produces
  (instrument symbols, side, qty, price, executed_at, exec_id, account), so
  the rest of the pipeline (hashing, persistence, UI) is exercised end-to-end.

- `AlpacaHTTPClient` — talks to the Alpaca Trading API over HTTPS via `httpx`.
  Requires an Alpaca paper (or live) account and the API key/secret in
  ALPACA_API_KEY_ID / ALPACA_API_SECRET_KEY. READ-ONLY: it only ever issues
  GET requests (account provenance + the FILL activities feed). It never
  places, amends, or cancels orders.

The Protocol's return type is `AlpacaImportResult` (trades + metadata about
which backend / account served them). Callers do not branch on backend.

Post-license, the managed investor-SMA path will move to the Alpaca Broker
API; that integration is documented elsewhere and intentionally not built
here.
"""

from __future__ import annotations

import hashlib
import random
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from decimal import Decimal, InvalidOperation
from typing import Literal, Protocol

from engine.config import get_settings

# Subset of trade side codes we accept and normalize to.
TradeSideStr = Literal["buy", "sell"]

# Default account string used by the mock backend. Alpaca paper account
# numbers look like "PA..."; this is a stable, obviously-synthetic value so
# the mock data is reproducible and never mistaken for a real account.
_MOCK_DEFAULT_ACCOUNT = "PA0MOCK001"


@dataclass(frozen=True, slots=True)
class AlpacaImportedTrade:
    """A single execution as we received it from Alpaca (or generated as mock).

    Shape matches `engine.routes.chain.TradeInput` so the result can flow
    directly into `/chain/build` without remapping.
    """

    instrument: str
    side: TradeSideStr
    qty: Decimal
    price: Decimal
    executed_at: datetime  # tz-aware UTC
    alpaca_exec_id: str
    alpaca_account: str


@dataclass(frozen=True, slots=True)
class AlpacaImportResult:
    """Wraps the trade list with provenance so the UI can show which backend
    served the data (and tag it 'mock' explicitly when it's mock)."""

    backend: Literal["mock", "paper", "live"]
    account_id: str
    trades: list[AlpacaImportedTrade] = field(default_factory=list)


class AlpacaBackendUnavailable(RuntimeError):
    """Raised when the requested backend cannot be served — e.g. the user set
    ALPACA_BACKEND=paper but the API credentials are missing, or the backend
    name is unknown. The route handler maps this to a 503 with a helpful
    message."""


class AlpacaConnectError(RuntimeError):
    """Raised on transient failures talking to the Alpaca REST API (network
    errors, non-2xx responses). Distinct from `AlpacaBackendUnavailable` so
    retry logic can target it specifically. The route handler maps this to a
    502."""


class AlpacaClient(Protocol):
    """All backends implement this. Synchronous — the route layer is sync.

    The provenance (which backend served the data) is carried on the
    result, not on the client, so callers don't need to introspect the
    instance type.
    """

    def import_executions(self, account_id: str | None, days: int) -> AlpacaImportResult:
        """Fetch the user's executions from the last `days` calendar days.

        If `account_id` is None, the backend picks a sensible default
        (mock uses its synthetic account, HTTP uses GET /v2/account).
        """
        ...


# =============================================================================
# Mock backend
# =============================================================================


# A small universe of liquid US large-caps + ETFs. Realistic-looking and avoids
# the appearance of cherry-picked tickers.
_MOCK_UNIVERSE: tuple[tuple[str, Decimal], ...] = (
    ("AAPL", Decimal("215.40")),
    ("MSFT", Decimal("438.10")),
    ("NVDA", Decimal("125.60")),
    ("GOOGL", Decimal("178.90")),
    ("AMZN", Decimal("198.30")),
    ("META", Decimal("525.80")),
    ("SPY", Decimal("568.20")),
    ("QQQ", Decimal("492.40")),
    ("TSLA", Decimal("242.10")),
    ("AMD", Decimal("142.30")),
)

# Approximate trading days per calendar day, used to map `days` to trade count.
_TRADES_PER_DAY = 0.7


@dataclass(slots=True)
class MockAlpacaClient:
    """Deterministic synthetic Alpaca responses.

    The seed is derived from the account_id so two different `account_id`s
    produce two distinct trade histories, but the same `account_id` is
    perfectly reproducible across calls (and across processes). This matters
    for testing and for any future caching.
    """

    backend: Literal["mock"] = "mock"

    def import_executions(  # noqa: PLR0912 -- linear simulation logic, refactoring would obscure
        self, account_id: str | None, days: int,
    ) -> AlpacaImportResult:
        account = (account_id or _MOCK_DEFAULT_ACCOUNT).strip() or _MOCK_DEFAULT_ACCOUNT
        days = max(1, min(days, 365 * 2))

        seed_int = int.from_bytes(hashlib.sha256(account.encode()).digest()[:8], "big")
        rng = random.Random(seed_int)

        # Anchor "now" deterministically inside a fixed day so test snapshots
        # don't drift hour-by-hour. We still want trades to *look* recent in
        # the UI, so we anchor to the call's UTC date at 21:00 (US market close)
        # — that's the only non-deterministic input, and it only shifts the
        # whole series, not its content.
        now = datetime.now(UTC).replace(hour=21, minute=0, second=0, microsecond=0)

        target_trades = max(8, int(days * _TRADES_PER_DAY))
        trades: list[AlpacaImportedTrade] = []

        # Open positions, FIFO. We always close before exceeding ~3 simultaneous.
        open_lots: dict[str, list[tuple[Decimal, Decimal]]] = {}

        # Spread trades roughly evenly across the lookback window. Skew slightly
        # toward more recent activity so the curve "feels" current.
        for i in range(target_trades):
            # Bias trade times toward the recent end via a quadratic.
            frac = (i / max(target_trades - 1, 1)) ** 0.85
            executed_at = now - timedelta(
                days=int(days * (1 - frac)),
                hours=rng.randint(0, 6),
                minutes=rng.randint(0, 59),
            )

            instrument, base_price = _MOCK_UNIVERSE[rng.randint(0, len(_MOCK_UNIVERSE) - 1)]

            # Should we open or close? Close if we have a position and (random or capacity).
            has_position = instrument in open_lots and open_lots[instrument]
            should_close = has_position and (
                rng.random() < 0.55
                or len(open_lots.get(instrument, [])) >= 3
            )

            if should_close and instrument in open_lots and open_lots[instrument]:
                qty, entry_price = open_lots[instrument].pop(0)
                # A profitable strategy: ~55% winners, ~3% avg win, ~2% avg loss.
                outcome = rng.random()
                if outcome < 0.55:
                    move = Decimal(str(rng.gauss(0.025, 0.012))).quantize(Decimal("0.0001"))
                    if move <= 0:
                        move = Decimal("0.005")
                else:
                    move = Decimal(str(-abs(rng.gauss(0.018, 0.010)))).quantize(Decimal("0.0001"))
                    if move >= 0:
                        move = Decimal("-0.003")
                exit_price = (entry_price * (Decimal("1") + move)).quantize(Decimal("0.01"))
                if exit_price <= 0:
                    exit_price = (entry_price * Decimal("0.90")).quantize(Decimal("0.01"))
                trades.append(
                    AlpacaImportedTrade(
                        instrument=instrument,
                        side="sell",
                        qty=qty,
                        price=exit_price,
                        executed_at=executed_at,
                        alpaca_exec_id=f"{account}.{i:06d}",
                        alpaca_account=account,
                    )
                )
                if not open_lots[instrument]:
                    del open_lots[instrument]
            else:
                # Open: random small drift from base_price.
                drift = Decimal(str(rng.gauss(0, 0.015))).quantize(Decimal("0.0001"))
                entry_price = (base_price * (Decimal("1") + drift)).quantize(Decimal("0.01"))
                if entry_price <= 0:
                    entry_price = base_price
                qty = Decimal(rng.choice([5, 10, 20, 25, 50, 100]))
                trades.append(
                    AlpacaImportedTrade(
                        instrument=instrument,
                        side="buy",
                        qty=qty,
                        price=entry_price,
                        executed_at=executed_at,
                        alpaca_exec_id=f"{account}.{i:06d}",
                        alpaca_account=account,
                    )
                )
                open_lots.setdefault(instrument, []).append((qty, entry_price))

        # Close any leftover open lots so the resulting chain has clean
        # round-trips (the equity-curve / metrics code prefers it).
        leftover_idx = target_trades
        for instrument, lots in list(open_lots.items()):
            for qty, entry_price in lots:
                executed_at = now - timedelta(hours=rng.randint(0, 12))
                move = Decimal(str(rng.gauss(0.01, 0.005))).quantize(Decimal("0.0001"))
                exit_price = (entry_price * (Decimal("1") + move)).quantize(Decimal("0.01"))
                if exit_price <= 0:
                    exit_price = entry_price
                trades.append(
                    AlpacaImportedTrade(
                        instrument=instrument,
                        side="sell",
                        qty=qty,
                        price=exit_price,
                        executed_at=executed_at,
                        alpaca_exec_id=f"{account}.{leftover_idx:06d}",
                        alpaca_account=account,
                    )
                )
                leftover_idx += 1

        # Sort by executed_at so chain order is well-defined regardless of the
        # interleaving above.
        trades.sort(key=lambda t: t.executed_at)

        return AlpacaImportResult(
            backend="mock",
            account_id=account,
            trades=trades,
        )


# =============================================================================
# HTTP backend (Alpaca Trading API over HTTPS)
# =============================================================================
#
# Pure, network-free parser helpers below so the fill-mapping logic is
# unit-testable without hitting the API. The HTTP client wires them to the
# live `account/activities/FILL` feed.


def _parse_alpaca_time(raw: object) -> datetime | None:
    """Normalize an Alpaca `transaction_time` to a tz-aware UTC datetime.

    Alpaca ships RFC3339 timestamps (e.g. '2024-01-02T15:30:00Z' or with a
    numeric offset). We accept any value `datetime.fromisoformat` understands
    after swapping a trailing 'Z' for '+00:00', convert to UTC, and return
    None for anything we can't parse — the caller drops the fill rather than
    raising on a single weird row.
    """
    if isinstance(raw, datetime):
        aware = raw if raw.tzinfo is not None else raw.replace(tzinfo=UTC)
        return aware.astimezone(UTC)
    if isinstance(raw, str):
        text = raw.strip()
        if not text:
            return None
        if text.endswith("Z"):
            text = text[:-1] + "+00:00"
        try:
            parsed = datetime.fromisoformat(text)
        except ValueError:
            return None
        if parsed.tzinfo is None:
            parsed = parsed.replace(tzinfo=UTC)
        return parsed.astimezone(UTC)
    return None


def _normalize_alpaca_side(raw: object) -> TradeSideStr | None:
    """Map an Alpaca fill `side` to our canonical buy/sell.

    Alpaca emits 'buy', 'sell', and 'sell_short'. We fold 'sell_short' into
    'sell' (a short sale is still a sell-side execution for chain/PnL
    purposes). Unknown values return None and the caller drops the row.
    """
    if not isinstance(raw, str):
        return None
    side = raw.strip().lower()
    if side == "buy":
        return "buy"
    if side in ("sell", "sell_short"):
        return "sell"
    return None


def _parse_fill(raw: dict, account: str) -> AlpacaImportedTrade | None:
    """Turn one Alpaca FILL activity dict into an AlpacaImportedTrade.

    Returns None (drop the row) for anything we can't faithfully map: missing
    symbol, unparseable side/decimal/time, or a non-positive qty/price. Pure —
    no network, no settings — so it's exercised directly in unit tests with
    sample FILL JSON.
    """
    symbol = raw.get("symbol")
    if not symbol or not isinstance(symbol, str):
        return None

    side = _normalize_alpaca_side(raw.get("side"))
    if side is None:
        return None

    try:
        qty = Decimal(str(raw.get("qty")))
        price = Decimal(str(raw.get("price")))
    except (InvalidOperation, ValueError, TypeError):
        return None
    if qty <= 0 or price <= 0:
        return None

    executed_at = _parse_alpaca_time(raw.get("transaction_time"))
    if executed_at is None:
        return None

    # Each fill activity has a globally unique "id"; fall back to order_id if
    # absent so we still carry a stable provenance handle.
    exec_id = raw.get("id") or raw.get("order_id")
    if not exec_id or not isinstance(exec_id, str):
        return None

    return AlpacaImportedTrade(
        instrument=symbol,
        side=side,
        qty=qty,
        price=price,
        executed_at=executed_at,
        alpaca_exec_id=exec_id,
        alpaca_account=account,
    )


# Alpaca caps page_size at 100 for the activities feed; cap total pages so a
# pathological account (or a bug) can't loop forever.
_FILL_PAGE_SIZE = 100
_MAX_FILL_PAGES = 50


@dataclass(slots=True)
class AlpacaHTTPClient:
    """Alpaca Trading API client. Talks to the paper or live REST API over
    HTTPS using `httpx`.

    Pre-flight checklist for the user (paper):
      1. Create an Alpaca account and generate paper API keys at
         app.alpaca.markets (Paper Trading > API Keys).
      2. Set ALPACA_API_KEY_ID and ALPACA_API_SECRET_KEY in .env.
      3. Set ALPACA_BACKEND=paper.
    See docs/alpaca-setup.md for the full walkthrough.

    READ-ONLY: the import path (`import_executions`) only ever issues GET
    requests (account provenance + the FILL activities feed). This client never
    places, amends, or cancels orders — paper execution is simulated in-engine
    and priced from Alpaca market data (see engine/routes/paper.py). No Broker API.
    """

    backend: Literal["paper", "live"] = "paper"

    def _base_url(self) -> str:
        settings = get_settings()
        if self.backend == "live":
            return settings.alpaca_live_base_url.rstrip("/")
        return settings.alpaca_paper_base_url.rstrip("/")

    def _headers(self) -> dict[str, str]:
        settings = get_settings()
        key = (settings.alpaca_api_key_id or "").strip()
        secret = (settings.alpaca_api_secret_key or "").strip()
        if not key or not secret:
            raise AlpacaBackendUnavailable(
                f"ALPACA_BACKEND={self.backend} requires ALPACA_API_KEY_ID and "
                "ALPACA_API_SECRET_KEY to be set. Generate paper keys at "
                "app.alpaca.markets and add them to .env. See "
                "docs/alpaca-setup.md for the full setup walkthrough."
            )
        return {
            "APCA-API-KEY-ID": key,
            "APCA-API-SECRET-KEY": secret,
            "Accept": "application/json",
        }

    def import_executions(self, account_id: str | None, days: int) -> AlpacaImportResult:
        # Import httpx lazily so the mock backend has zero dependency on the
        # HTTP path being importable, and so config errors surface cleanly.
        import httpx  # noqa: PLC0415

        settings = get_settings()
        headers = self._headers()  # raises AlpacaBackendUnavailable if creds missing
        base_url = self._base_url()
        days = max(1, min(days, 365 * 2))
        timeout = settings.alpaca_timeout_s

        try:
            with httpx.Client(base_url=base_url, headers=headers, timeout=timeout) as http:
                # Provenance: prefer the explicit account_id, then the env
                # default, then the account_number Alpaca reports.
                account = (account_id or "").strip() or (settings.alpaca_account or "").strip()
                # READ-ONLY: GET /v2/account for provenance. We never POST.
                acct_resp = http.get("/v2/account")
                acct_resp.raise_for_status()
                acct_json = acct_resp.json()
                if not account:
                    account = str(
                        acct_json.get("account_number") or acct_json.get("id") or "unknown"
                    )

                # Paginate the FILL activities feed. The cursor is the `id` of
                # the last activity on the previous page (page_token). READ-ONLY.
                after = (datetime.now(UTC) - timedelta(days=days)).strftime(
                    "%Y-%m-%dT%H:%M:%SZ"
                )
                raw_fills: list[dict] = []
                page_token: str | None = None
                for _ in range(_MAX_FILL_PAGES):
                    params: dict[str, str | int] = {
                        "after": after,
                        "direction": "asc",
                        "page_size": _FILL_PAGE_SIZE,
                    }
                    if page_token is not None:
                        params["page_token"] = page_token
                    resp = http.get("/v2/account/activities/FILL", params=params)
                    resp.raise_for_status()
                    page = resp.json()
                    if not isinstance(page, list) or not page:
                        break
                    raw_fills.extend(p for p in page if isinstance(p, dict))
                    if len(page) < _FILL_PAGE_SIZE:
                        break
                    last = page[-1]
                    page_token = last.get("id") if isinstance(last, dict) else None
                    if not page_token:
                        break
        except httpx.HTTPError as e:
            raise AlpacaConnectError(
                f"Could not reach the Alpaca Trading API at {base_url}. "
                f"Details: {e}"
            ) from e

        trades: list[AlpacaImportedTrade] = []
        for raw in raw_fills:
            parsed = _parse_fill(raw, account)
            if parsed is not None:
                trades.append(parsed)

        trades.sort(key=lambda t: t.executed_at)
        return AlpacaImportResult(
            backend=self.backend,
            account_id=account,
            trades=trades,
        )


# =============================================================================
# Factory
# =============================================================================


def get_alpaca_client(backend_override: str | None = None) -> AlpacaClient:
    """Return the Alpaca client configured by ALPACA_BACKEND (or override).

    `backend_override` lets tests pin a specific backend without mutating env.
    """
    settings = get_settings()
    backend = (backend_override or settings.alpaca_backend).lower().strip()
    if backend == "mock":
        return MockAlpacaClient()
    if backend == "paper":
        return AlpacaHTTPClient("paper")
    if backend == "live":
        # Pre-license we never select "live" from the marketplace flow; the
        # only difference from "paper" is the base URL. SEAM (Transition B):
        # real managed-SMA execution does NOT go through here — the Trading API
        # `live` path stays read-only forever. It goes through the Broker client
        # below, gated on settings.licensed_live_enabled.
        return AlpacaHTTPClient("live")
    raise AlpacaBackendUnavailable(
        f"Unknown ALPACA_BACKEND={backend!r}. Expected one of: mock, paper, live."
    )


# =============================================================================
# SEAM (Transition B): licensed managed-SMA money path — Alpaca Broker API
# =============================================================================
#
# Post-license, each investor holds a real sub-account (SMA) traded via the
# Broker API. That is a *different* product from the Trading API above: a
# different base URL (broker-api.alpaca.markets), different auth (HTTP Basic
# with a broker key, not the APCA-API-* headers), and a per-account order
# surface (POST /v1/trading/accounts/{account_id}/orders). The new client lands
# HERE, beside MockAlpacaClient / AlpacaHTTPClient, implementing account
# lifecycle (create / KYC / fund) plus per-sub-account trading. It MUST be gated
# on settings.licensed_live_enabled — never on ALPACA_BACKEND=live. The exact
# `investor = desk x ratio` proportionality used by the paper sim does not
# survive real per-account fills; see docs/transition-to-live.md "Transition B".


def get_broker_client() -> AlpacaClient:
    """Return the licensed Broker-API client for the managed-SMA money path.

    NOT IMPLEMENTED pre-license. This is the explicit, greppable seam for
    Transition B: a real implementation creates/KYCs investor sub-accounts and
    places per-account orders via the Alpaca Broker API, gated behind
    settings.licensed_live_enabled (which itself hard-fails at boot until this
    lands — see engine.config.get_settings). See docs/transition-to-live.md.
    """
    raise NotImplementedError(
        "The licensed Broker-API money path is not built pre-license. "
        "See docs/transition-to-live.md (Transition B)."
    )
