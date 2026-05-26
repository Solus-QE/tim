"""IBKR client implementations.

Two backends share one Protocol so the route handler is backend-agnostic:

- `MockIBKRClient` — deterministic synthetic trades. Default in dev. Works
  without any IBKR credentials, network access, or TWS install. The data
  it returns is intentionally shaped exactly like what a real IBKR call
  produces (instrument symbols, side, qty, price, executed_at, exec_id,
  account), so the rest of the pipeline (hashing, persistence, UI) is
  exercised end-to-end.

- `SandboxIBKRClient` — connects to a locally-running TWS or IB Gateway via
  `ib_async`. Requires (a) the user to have an IBKR paper account, (b) TWS
  or Gateway installed and logged in with API enabled, (c) the `ib_async`
  Python package installed (`uv add ib_async` in apps/engine). All three
  are external to this codebase; the integration is *ready* but cannot
  *run* without them.

The Protocol's return type is `IBKRImportResult` (trades + metadata about
which backend / account served them). Callers do not branch on backend.
"""

from __future__ import annotations

import hashlib
import random
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from typing import Literal, Protocol

from engine.config import get_settings

# Subset of IBKR side codes we accept and normalize to.
TradeSideStr = Literal["buy", "sell"]


@dataclass(frozen=True, slots=True)
class IBKRImportedTrade:
    """A single execution as we received it from IBKR (or generated as mock).

    Shape matches `engine.routes.chain.TradeInput` so the result can flow
    directly into `/chain/build` without remapping.
    """

    instrument: str
    side: TradeSideStr
    qty: Decimal
    price: Decimal
    executed_at: datetime  # tz-aware UTC
    ibkr_exec_id: str
    ibkr_account: str


@dataclass(frozen=True, slots=True)
class IBKRImportResult:
    """Wraps the trade list with provenance so the UI can show which backend
    served the data (and tag it 'mock' explicitly when it's mock)."""

    backend: Literal["mock", "sandbox", "live"]
    account_id: str
    trades: list[IBKRImportedTrade] = field(default_factory=list)


class IBKRBackendUnavailable(RuntimeError):
    """Raised when the requested backend cannot be served — e.g. the user set
    IBKR_BACKEND=sandbox but `ib_async` is not installed, or TWS is not
    reachable. The route handler maps this to a 503 with a helpful message."""


class IBKRConnectError(RuntimeError):
    """Raised on transient connection failures to TWS/Gateway. Distinct from
    `IBKRBackendUnavailable` so retry logic can target it specifically."""


class IBKRClient(Protocol):
    """All backends implement this. Synchronous — the route layer is sync.

    The provenance (which backend served the data) is carried on the
    result, not on the client, so callers don't need to introspect the
    instance type.
    """

    def import_executions(self, account_id: str | None, days: int) -> IBKRImportResult:
        """Fetch the user's executions from the last `days` calendar days.

        If `account_id` is None, the backend picks a sensible default
        (mock uses 'DU0000001-mock', sandbox uses the first managed account).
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
class MockIBKRClient:
    """Deterministic synthetic IBKR responses.

    The seed is derived from the account_id so two different `account_id`s
    produce two distinct trade histories, but the same `account_id` is
    perfectly reproducible across calls (and across processes). This matters
    for testing and for any future caching.
    """

    backend: Literal["mock"] = "mock"

    def import_executions(  # noqa: PLR0912 -- linear simulation logic, refactoring would obscure
        self, account_id: str | None, days: int,
    ) -> IBKRImportResult:
        account = (account_id or "DU0000001-mock").strip() or "DU0000001-mock"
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
        trades: list[IBKRImportedTrade] = []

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
                    IBKRImportedTrade(
                        instrument=instrument,
                        side="sell",
                        qty=qty,
                        price=exit_price,
                        executed_at=executed_at,
                        ibkr_exec_id=f"{account}.{i:06d}",
                        ibkr_account=account,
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
                    IBKRImportedTrade(
                        instrument=instrument,
                        side="buy",
                        qty=qty,
                        price=entry_price,
                        executed_at=executed_at,
                        ibkr_exec_id=f"{account}.{i:06d}",
                        ibkr_account=account,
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
                    IBKRImportedTrade(
                        instrument=instrument,
                        side="sell",
                        qty=qty,
                        price=exit_price,
                        executed_at=executed_at,
                        ibkr_exec_id=f"{account}.{leftover_idx:06d}",
                        ibkr_account=account,
                    )
                )
                leftover_idx += 1

        # Sort by executed_at so chain order is well-defined regardless of the
        # interleaving above.
        trades.sort(key=lambda t: t.executed_at)

        return IBKRImportResult(
            backend="mock",
            account_id=account,
            trades=trades,
        )


# =============================================================================
# Sandbox backend (TWS / IB Gateway via ib_async)
# =============================================================================


def _parse_ibkr_execution_time(raw: object) -> datetime | None:
    """Normalize IBKR's `Execution.time` to a tz-aware UTC datetime.

    `ib_async` usually returns a datetime, but historical fills can come back
    as the raw '20251201  10:00:00' string IBKR ships over the wire. We
    accept both and return None for anything we can't parse — the caller
    drops the fill rather than raising on a single weird row.
    """
    if isinstance(raw, datetime):
        return raw if raw.tzinfo is not None else raw.replace(tzinfo=UTC)
    if isinstance(raw, str):
        from contextlib import suppress  # noqa: PLC0415 -- local helper

        with suppress(ValueError):
            return datetime.strptime(raw.strip(), "%Y%m%d  %H:%M:%S").replace(tzinfo=UTC)
    return None


def _normalize_ibkr_side(raw: str | None) -> TradeSideStr | None:
    side_raw = (raw or "").upper()
    if side_raw in ("BOT", "BUY", "B"):
        return "buy"
    if side_raw in ("SLD", "SELL", "S", "SS"):
        return "sell"
    return None


@dataclass(slots=True)
class SandboxIBKRClient:
    """Real IBKR sandbox client. Connects to TWS or IB Gateway running on the
    same host as the engine (or wherever IBKR_HOST points).

    Pre-flight checklist for the user:
      1. Open an IBKR paper account at interactivebrokers.com.
      2. Install TWS or IB Gateway. Sign in with paper credentials.
      3. In TWS:     File > Global Configuration > API > Settings >
                     "Enable ActiveX and Socket Clients" + port 7497 (paper).
         In Gateway: Configure > Settings > API > Socket port 4002 (paper).
         Trusted IPs: 127.0.0.1.
      4. `cd apps/engine && uv add ib_async`.
      5. Set IBKR_BACKEND=sandbox in .env (and IBKR_PORT to match your install).
    See docs/ibkr-setup.md for the full walkthrough.
    """

    backend: Literal["sandbox"] = "sandbox"

    def import_executions(self, account_id: str | None, days: int) -> IBKRImportResult:
        # We import `ib_async` lazily so the mock backend has zero IBKR
        # dependencies and so an unconfigured dev env doesn't crash on engine
        # boot. The lazy import also lets us surface a clear error message
        # when the user flips IBKR_BACKEND=sandbox without installing the lib.
        # pyright will complain that `ib_async` is unresolved in dev envs that
        # haven't installed it -- that's correct and intentional.
        try:
            from ib_async import (  # noqa: PLC0415  # pyright: ignore[reportMissingImports]
                IB,
                ExecutionFilter,
            )
        except ImportError as e:
            raise IBKRBackendUnavailable(
                "IBKR_BACKEND=sandbox requires the `ib_async` package. "
                "Install it with: `cd apps/engine && uv add ib_async`. "
                "See docs/ibkr-setup.md for the full setup walkthrough."
            ) from e

        from contextlib import suppress  # noqa: PLC0415 -- only needed on the sandbox path

        settings = get_settings()
        ib = IB()
        try:
            ib.connect(
                host=settings.ibkr_host,
                port=settings.ibkr_port,
                clientId=settings.ibkr_client_id,
                timeout=settings.ibkr_timeout_s,
                readonly=True,  # Belt-and-suspenders: we never place orders.
            )
        except Exception as e:  # network/TWS errors take many shapes
            raise IBKRConnectError(
                f"Could not connect to TWS/Gateway at "
                f"{settings.ibkr_host}:{settings.ibkr_port}. Is it running with "
                f"API enabled? Details: {e}"
            ) from e

        try:
            # Pick the account: explicit arg > IBKR_ACCOUNT env > first managed.
            managed = list(ib.managedAccounts() or ())
            chosen_account = (
                (account_id or "").strip()
                or (settings.ibkr_account or "").strip()
                or (managed[0] if managed else "")
            )
            if not chosen_account:
                raise IBKRConnectError("No managed account visible from TWS/Gateway.")

            cutoff = datetime.now(UTC) - timedelta(days=max(1, min(days, 365 * 2)))
            filt = ExecutionFilter(
                acctCode=chosen_account,
                time=cutoff.strftime("%Y%m%d-%H:%M:%S"),
            )
            fills = ib.reqExecutions(filt)
        finally:
            with suppress(Exception):
                ib.disconnect()

        trades: list[IBKRImportedTrade] = []
        for fill in fills:
            contract = fill.contract
            execution = fill.execution
            symbol = getattr(contract, "symbol", None) or getattr(
                contract, "localSymbol", None
            )
            if not symbol:
                continue
            side = _normalize_ibkr_side(execution.side)
            if side is None:
                continue

            try:
                qty = Decimal(str(execution.shares))
                price = Decimal(str(execution.price))
            except Exception:  # IBKR can return junk on rare fills; drop the row
                continue
            if qty <= 0 or price <= 0:
                continue

            executed_at = _parse_ibkr_execution_time(execution.time)
            if executed_at is None:
                continue

            trades.append(
                IBKRImportedTrade(
                    instrument=symbol,
                    side=side,
                    qty=qty,
                    price=price,
                    executed_at=executed_at,
                    ibkr_exec_id=execution.execId,
                    ibkr_account=execution.acctNumber or chosen_account,
                )
            )

        trades.sort(key=lambda t: t.executed_at)
        return IBKRImportResult(
            backend="sandbox",
            account_id=chosen_account,
            trades=trades,
        )


# =============================================================================
# Factory
# =============================================================================


def get_ibkr_client(backend_override: str | None = None) -> IBKRClient:
    """Return the IBKR client configured by IBKR_BACKEND (or override).

    `backend_override` lets tests pin a specific backend without mutating env.
    """
    settings = get_settings()
    backend = (backend_override or settings.ibkr_backend).lower().strip()
    if backend == "mock":
        return MockIBKRClient()
    if backend in ("sandbox", "live"):
        # We intentionally use the same client for "live" — the only thing that
        # changes is the TWS/Gateway port. Pre-license we never select "live"
        # from the marketplace flow.
        return SandboxIBKRClient()
    raise IBKRBackendUnavailable(
        f"Unknown IBKR_BACKEND={backend!r}. Expected one of: mock, sandbox, live."
    )
