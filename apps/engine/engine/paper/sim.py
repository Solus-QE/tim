"""Deterministic paper-fill + mirror compute. PAPER ONLY, no real money.

A trader places an order on their desk; we fill it at a simulated mark price and
scale the fill into each active investor mirror account using the exact same
proportional rule as ``engine/mirror/replay.py``:

    investor_qty = trader_qty * r
    investor_pnl = trader_pnl * r
    r            = investor_start_equity / desk_start_equity

Because the mirror is exactly proportional (identical prices, scaled quantity),
the investor's realized PnL is the trader's realized PnL times ``r`` - we never
re-run FIFO per investor.

Positions, cash, and equity are never stored - they are a pure function of the
fill ledger, derived on read. This module only computes the *new* fills produced
by one order; the web app persists them.

Determinism: the mark price for a symbol is a pure function of ``(symbol, tick)``
where ``tick`` is the count of prior desk fills, so the same sequence of orders
always reproduces the same fills.
"""

from __future__ import annotations

import hashlib
import math
from dataclasses import dataclass
from decimal import Decimal

# A small universe of plausible marks so common tickers look right in the demo.
# Unknown symbols get a stable hash-derived base. Arbitrary, not market data.
_BASE_UNIVERSE: dict[str, Decimal] = {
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

_QTY_8DP = Decimal("0.00000001")
_USD_2DP = Decimal("0.01")
DEFAULT_DESK_EQUITY = Decimal("100000")


@dataclass(frozen=True, slots=True)
class PaperFillResult:
    account_id: str
    symbol: str
    side: str  # "buy" | "sell"
    qty: Decimal
    price: Decimal
    realized_pnl_usd: Decimal


@dataclass(frozen=True, slots=True)
class PaperOrderResult:
    symbol: str
    side: str
    fill_price: Decimal
    trader_fill: PaperFillResult
    mirror_fills: list[PaperFillResult]


class OversellError(ValueError):
    """Raised when a sell exceeds the desk's open position in that symbol.

    Phase 1 paper has no naked shorts: you can only sell what you hold.
    """

    def __init__(self, symbol: str, qty: Decimal, held: Decimal) -> None:
        super().__init__(
            f"cannot sell {qty} {symbol}: open position is {held} "
            f"(Phase 1 paper has no shorting)"
        )
        self.symbol = symbol
        self.qty = qty
        self.held = held


def _base_price(symbol: str) -> Decimal:
    if symbol in _BASE_UNIVERSE:
        return _BASE_UNIVERSE[symbol]
    h = int.from_bytes(hashlib.sha256(symbol.encode("utf-8")).digest()[:4], "big")
    return Decimal(20 + (h % 480))  # stable 20..500


def mark_price(symbol: str, tick: int) -> Decimal:
    """Deterministic simulated mark for ``symbol`` at sequence position ``tick``.

    A slow sinusoidal trend (so holding a position has a directional outcome)
    plus a per-(symbol, tick) hash jitter (so entries and exits differ). Pure and
    reproducible. Never returns a non-positive price.
    """
    base = _base_price(symbol)
    digest = hashlib.sha256(f"{symbol}:{tick}".encode()).digest()
    jitter = (int.from_bytes(digest[:4], "big") / 2**32 - 0.5) * 0.04  # +-2%
    trend = math.sin(tick / 6.0) * 0.05  # +-5% slow wave
    price = (base * (Decimal("1") + Decimal(str(trend + jitter)))).quantize(_USD_2DP)
    return price if price > 0 else base


def _apply_fill(
    lots: list[list[Decimal]], side: str, qty: Decimal, price: Decimal
) -> Decimal:
    """Apply one fill to a symbol's FIFO open lots in place; return realized PnL."""
    if side == "buy":
        lots.append([qty, price])
        return Decimal("0")
    realized = Decimal("0")
    remaining = qty
    while remaining > 0 and lots:
        lot_qty, lot_price = lots[0]
        close = min(remaining, lot_qty)
        realized += close * (price - lot_price)
        remaining -= close
        if close == lot_qty:
            lots.pop(0)
        else:
            lots[0] = [lot_qty - close, lot_price]
    return realized


def _held(lots: list[list[Decimal]]) -> Decimal:
    return sum((lot[0] for lot in lots), Decimal("0"))


def held_qty(
    desk_fills: list[tuple[str, str, Decimal, Decimal]], symbol: str
) -> Decimal:
    """Open position in ``symbol`` implied by the desk's prior fills (FIFO).

    The route uses this to pre-check oversell *before* placing a real Alpaca
    paper order, so we never submit a sell to the broker that our own ledger
    would then reject (which would desync the paper account from the broker).
    """
    lots: list[list[Decimal]] = []
    for fill_symbol, fill_side, fill_qty, fill_price in desk_fills:
        if fill_symbol == symbol:
            _apply_fill(lots, fill_side, fill_qty, fill_price)
    return _held(lots)


def compute_order(
    *,
    symbol: str,
    side: str,
    qty: Decimal,
    desk_account_id: str,
    desk_starting_equity: Decimal,
    desk_fills: list[tuple[str, str, Decimal, Decimal]],
    mirrors: list[tuple[str, Decimal]],
    fill_price: Decimal | None = None,
) -> PaperOrderResult:
    """Fill one desk order and scale it into every active investor mirror.

    ``desk_fills`` is the desk's prior fills as ``(symbol, side, qty, price)`` in
    chronological order; we rebuild FIFO open lots from them. ``mirrors`` is
    ``(account_id, starting_equity)`` for each active investor mirror.

    ``fill_price`` overrides the simulated mark with a real fill price — the
    paper backend passes the Alpaca paper order's ``filled_avg_price`` here, so
    the desk fill and every mirror use the broker's actual price. When ``None``
    (the mock backend) the deterministic :func:`mark_price` is used.

    Raises :class:`OversellError` if a sell exceeds the desk's open position.
    """
    open_lots: dict[str, list[list[Decimal]]] = {}
    for fill_symbol, fill_side, fill_qty, fill_price_prior in desk_fills:
        _apply_fill(
            open_lots.setdefault(fill_symbol, []), fill_side, fill_qty, fill_price_prior
        )
    tick = len(desk_fills)

    price = fill_price if fill_price is not None else mark_price(symbol, tick)
    sym_lots = open_lots.setdefault(symbol, [])
    if side == "sell":
        held = _held(sym_lots)
        if qty > held:
            raise OversellError(symbol, qty, held)

    trader_realized = _apply_fill(sym_lots, side, qty, price)

    trader_fill = PaperFillResult(
        account_id=desk_account_id,
        symbol=symbol,
        side=side,
        qty=qty,
        price=price,
        realized_pnl_usd=trader_realized.quantize(_USD_2DP),
    )

    mirror_fills: list[PaperFillResult] = []
    if desk_starting_equity > 0:
        for acc_id, starting in mirrors:
            ratio = starting / desk_starting_equity
            mirror_fills.append(
                PaperFillResult(
                    account_id=acc_id,
                    symbol=symbol,
                    side=side,
                    qty=(qty * ratio).quantize(_QTY_8DP),
                    price=price,
                    realized_pnl_usd=(trader_realized * ratio).quantize(_USD_2DP),
                )
            )

    return PaperOrderResult(
        symbol=symbol,
        side=side,
        fill_price=price,
        trader_fill=trader_fill,
        mirror_fills=mirror_fills,
    )
