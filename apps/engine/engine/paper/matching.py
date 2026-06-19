"""Paper matching engine: market-order slippage, the liquidity guardrail, the
limit-order trigger rule, and cash derivation. Pure and deterministic. PAPER ONLY.

The actual fill + FIFO realized PnL + investor-mirror scaling stay in
``engine/paper/sim.py`` (``compute_order``). This module decides the fill *price*
and whether an order is allowed to fill, given a live quote + day volume from
Alpaca Market Data (or the deterministic mock). Everything here is a pure function of its
inputs, so it is unit-tested without a database or network.
"""

from __future__ import annotations

import hashlib
from decimal import Decimal

from engine.config import get_settings
from engine.paper.sim import OversellError  # re-exported so callers import one place

__all__ = [
    "InsufficientFundsError",
    "LiquidityError",
    "MarketClosedError",
    "OversellError",
    "apply_slippage",
    "check_liquidity",
    "derive_cash",
    "limit_triggered",
]

# Fills are stored at 8dp (Numeric(20, 8)); quantize here so a slipped price never
# overflows the column.
_PRICE_QUANTUM = Decimal("0.00000001")
_BPS = Decimal("10000")


class LiquidityError(ValueError):
    """A paper order would absorb an unrealistic share of real day volume."""


class MarketClosedError(RuntimeError):
    """A market order was placed while the US market is closed."""


class InsufficientFundsError(ValueError):
    """A buy would overspend the desk's derived cash."""

    def __init__(self, needed: Decimal, available: Decimal) -> None:
        super().__init__(
            f"insufficient paper cash: need ${needed:.2f}, have ${available:.2f}"
        )
        self.needed = needed
        self.available = available


def _slippage_bps(seed: str, lo: Decimal, hi: Decimal) -> Decimal:
    """Deterministic pseudo-random slippage in ``[lo, hi]`` bps from ``seed``.

    Hashing the seed (not ``random``) keeps the fill reproducible across processes
    and across test runs, which the rest of the paper sim relies on.
    """
    if hi <= lo:
        return lo
    h = int.from_bytes(hashlib.sha256(seed.encode()).digest()[:8], "big")
    frac = Decimal(h % 1_000_000) / Decimal(1_000_000)  # [0, 1)
    return lo + (hi - lo) * frac


def apply_slippage(
    price: Decimal, side: str, *, symbol: str, qty: Decimal, nonce: str = ""
) -> Decimal:
    """Apply randomized market-order slippage to a quote.

    Slippage is drawn deterministically from ``[PAPER_SLIPPAGE_MIN_BPS,
    PAPER_SLIPPAGE_MAX_BPS]`` (default 1-5 bps = 0.01%-0.05%). Market friction:
    a buy fills slightly *higher*, a sell slightly *lower*. Limit fills do NOT use
    this (the limit price is the control). Never returns a non-positive price.
    """
    settings = get_settings()
    lo = Decimal(str(settings.paper_slippage_min_bps))
    hi = Decimal(str(settings.paper_slippage_max_bps))
    bps = _slippage_bps(f"{symbol}:{side}:{qty}:{price}:{nonce}", lo, hi)
    factor = bps / _BPS
    filled = price * (Decimal("1") + factor) if side == "buy" else price * (Decimal("1") - factor)
    filled = filled.quantize(_PRICE_QUANTUM)
    return filled if filled > 0 else price.quantize(_PRICE_QUANTUM)


def check_liquidity(qty: Decimal, day_volume: Decimal) -> None:
    """Reject an order that would absorb more than ``PAPER_MAX_VOLUME_SHARE`` of
    the symbol's real day volume. A non-positive ``day_volume`` (no feed data)
    does not block — we only guard when we actually know the volume.
    """
    share = Decimal(str(get_settings().paper_max_volume_share))
    if day_volume <= 0 or share <= 0:
        return
    cap = day_volume * share
    if qty > cap:
        raise LiquidityError(
            f"order for {qty} shares exceeds the liquidity guardrail "
            f"({share * 100:.2f}% of {day_volume:.0f} day volume = "
            f"{cap.quantize(Decimal('1'))} shares). Paper orders cannot absorb an "
            "unrealistic share of real market volume."
        )


def limit_triggered(side: str, limit_price: Decimal, quote_price: Decimal) -> bool:
    """Whether a resting limit order should fill at the current quote.

    A buy limit fills when the market trades at or below the limit; a sell limit
    fills at or above it. (The fill price is the limit price — see the sweep.)
    """
    if side == "buy":
        return quote_price <= limit_price
    return quote_price >= limit_price


def derive_cash(
    starting_equity: Decimal, fills: list[tuple[str, str, Decimal, Decimal]]
) -> Decimal:
    """Desk cash implied by its fill ledger: starting equity minus net buy
    outflow plus net sell inflow. ``fills`` is ``(symbol, side, qty, price)`` in
    any order (cash is order-independent). Mirrors lib/paper.ts cash derivation.
    """
    cash = Decimal(starting_equity)
    for _symbol, side, qty, price in fills:
        if side == "buy":
            cash -= qty * price
        else:
            cash += qty * price
    return cash
