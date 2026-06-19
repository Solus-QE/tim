"""Build an evenly-spaced, market-marked equity curve for a paper account.

Given the account's fill ledger + starting equity + historical bars per symbol,
produce equity at each bar timestamp:

    equity(t) = cash(t) + sum_symbol held_qty(symbol, t) * close(symbol, t)

This makes the curve move continuously with the market (not flat between fills)
and evenly spaced in time (one bar = one step), instead of stepping only at fill
times. Pure and deterministic. PAPER ONLY, display-only.
"""

from __future__ import annotations

from bisect import bisect_right
from dataclasses import dataclass
from datetime import datetime
from decimal import Decimal

from engine.marketdata import Bar


@dataclass(frozen=True, slots=True)
class EquityPoint:
    at: datetime
    equity: Decimal


# Adaptive bar resolution: pick the finest timeframe whose bar count over the
# span stays in the low hundreds (smooth chart, one API page, dynamic look).
def pick_timeframe(span_seconds: float) -> str:
    days = span_seconds / 86_400.0
    if days <= 1:
        return "1Min"
    if days <= 5:
        return "5Min"
    if days <= 15:
        return "15Min"
    if days <= 57:
        return "1Hour"
    return "1Day"


def build_equity_curve(
    starting_equity: Decimal,
    fills: list[tuple[str, str, Decimal, Decimal, datetime]],
    bars_by_symbol: dict[str, list[Bar]],
) -> list[EquityPoint]:
    """Equity at each unique bar timestamp across all symbols.

    ``fills`` is ``(symbol, side, qty, price, filled_at)``; order doesn't matter
    (sorted here). ``bars_by_symbol`` is ``{symbol: [Bar(t, close)]}`` ascending.
    A held symbol with no bars simply isn't marked (its position is omitted from
    market value) rather than crashing.
    """
    grid = sorted({b.t for bars in bars_by_symbol.values() for b in bars})
    if not grid:
        return []

    sym_times = {s: [b.t for b in bars] for s, bars in bars_by_symbol.items()}
    sym_close = {s: [b.close for b in bars] for s, bars in bars_by_symbol.items()}
    ordered = sorted(fills, key=lambda f: f[4])

    points: list[EquityPoint] = []
    fi = 0
    cash = Decimal(starting_equity)
    held: dict[str, Decimal] = {}

    for t in grid:
        # Apply every fill that has happened at or before this bar.
        while fi < len(ordered) and ordered[fi][4] <= t:
            symbol, side, qty, price, _ = ordered[fi]
            if side == "buy":
                cash -= qty * price
                held[symbol] = held.get(symbol, Decimal(0)) + qty
            else:
                cash += qty * price
                held[symbol] = held.get(symbol, Decimal(0)) - qty
            fi += 1

        # Mark every open position at its as-of bar close.
        market_value = Decimal(0)
        for symbol, qty in held.items():
            if qty <= 0:
                continue
            times = sym_times.get(symbol)
            if not times:
                continue
            idx = bisect_right(times, t) - 1
            if idx < 0:
                continue
            market_value += qty * sym_close[symbol][idx]

        points.append(EquityPoint(at=t, equity=cash + market_value))

    return points
