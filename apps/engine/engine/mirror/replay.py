"""Replay a trader's trades into a single investor's account.

Model:
- Trader operates with a notional starting equity E_trader (Phase 0 default
  $100K, matches the analytics module).
- Investor allocates A dollars. The mirror ratio is r = A / E_trader.
- For each trader trade of quantity q, the investor account does q * r.
- Fractional shares are allowed (IBKR Family Advisor supports them and the
  whole architecture sits on it; we don't truncate).
- Investor PnL on a closed lot = trader_lot_PnL * r exactly. Equity moves
  identically scaled.

What we do NOT model in Phase 3 (Phase 4+ work):
- Slippage and partial fills (in live execution, sub-accounts may get filled
  at slightly different prices than the master)
- Trader account NAV changes affecting r over time (the simple model uses
  a fixed r; live we'd rebalance r as the trader's NAV moves)
- Performance fee accrual on the investor side (done in a separate analytics
  pass; not part of the mirror simulation)

What we get from this very simple model:
- A side-by-side equity curve (trader vs investor) that tracks identically
  scaled — the demo "see, your account did the same thing"
- A per-trade ledger so the investor can see every fill in their own account
- An ending PnL that exactly equals trader_total_return * allocation
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from decimal import Decimal

from engine.verification.hash_chain import Trade, TradeSide

DEFAULT_TRADER_STARTING_EQUITY = Decimal("100000")


@dataclass(frozen=True, slots=True)
class MirrorTrade:
    chain_index: int
    instrument: str
    side: TradeSide
    trader_qty: Decimal
    investor_qty: Decimal
    price: Decimal
    executed_at: datetime
    realized_pnl_investor: Decimal


@dataclass(frozen=True, slots=True)
class MirrorPoint:
    at: datetime
    trader_equity: Decimal
    investor_equity: Decimal
    cumulative_pnl_investor: Decimal


@dataclass(frozen=True, slots=True)
class MirrorReplay:
    allocation_usd: Decimal
    mirror_ratio: Decimal
    ending_investor_equity: Decimal
    total_return: Decimal
    total_pnl_investor: Decimal
    trader_total_return: Decimal
    trades: list[MirrorTrade]
    curve: list[MirrorPoint]


def replay_for_investor(
    trades: list[Trade],
    allocation_usd: Decimal,
    trader_starting_equity: Decimal = DEFAULT_TRADER_STARTING_EQUITY,
) -> MirrorReplay:
    """Run the trader's trades through the investor's allocation.

    All math is in Decimal so $1.005 + $0.005 is $1.01 and not $1.0099999.
    """
    if allocation_usd <= 0:
        raise ValueError("allocation_usd must be positive")
    if trader_starting_equity <= 0:
        raise ValueError("trader_starting_equity must be positive")

    ratio = allocation_usd / trader_starting_equity

    # FIFO matching, same as engine.analytics.equity_curve, applied twice in
    # lockstep — once for the trader, once for the investor.
    trader_open: dict[str, list[tuple[Decimal, Decimal]]] = {}
    investor_open: dict[str, list[tuple[Decimal, Decimal]]] = {}
    trader_pnl = Decimal("0")
    investor_pnl = Decimal("0")
    mirror_trades: list[MirrorTrade] = []
    curve: list[MirrorPoint] = []

    for i, t in enumerate(trades):
        inv_qty = (t.qty * ratio).quantize(Decimal("0.00000001"))
        realized_inv = Decimal("0")

        t_lots = trader_open.setdefault(t.instrument, [])
        i_lots = investor_open.setdefault(t.instrument, [])

        if t.side == TradeSide.BUY:
            t_lots.append((t.qty, t.price))
            i_lots.append((inv_qty, t.price))
        else:  # SELL
            remaining_t = t.qty
            while remaining_t > 0 and t_lots:
                lot_qty, lot_price = t_lots[0]
                close_qty = min(remaining_t, lot_qty)
                trader_pnl += close_qty * (t.price - lot_price)
                remaining_t -= close_qty
                if close_qty == lot_qty:
                    t_lots.pop(0)
                else:
                    t_lots[0] = (lot_qty - close_qty, lot_price)

            remaining_i = inv_qty
            while remaining_i > 0 and i_lots:
                lot_qty, lot_price = i_lots[0]
                close_qty = min(remaining_i, lot_qty)
                step = close_qty * (t.price - lot_price)
                investor_pnl += step
                realized_inv += step
                remaining_i -= close_qty
                if close_qty == lot_qty:
                    i_lots.pop(0)
                else:
                    i_lots[0] = (lot_qty - close_qty, lot_price)

        trader_equity = trader_starting_equity + trader_pnl
        investor_equity = allocation_usd + investor_pnl

        mirror_trades.append(
            MirrorTrade(
                chain_index=i,
                instrument=t.instrument,
                side=t.side,
                trader_qty=t.qty,
                investor_qty=inv_qty,
                price=t.price,
                executed_at=t.executed_at,
                realized_pnl_investor=realized_inv,
            )
        )
        curve.append(
            MirrorPoint(
                at=t.executed_at,
                trader_equity=trader_equity,
                investor_equity=investor_equity,
                cumulative_pnl_investor=investor_pnl,
            )
        )

    ending_investor_equity = curve[-1].investor_equity if curve else allocation_usd
    investor_total_return = (
        (ending_investor_equity - allocation_usd) / allocation_usd if allocation_usd > 0 else Decimal("0")
    )
    trader_total_return = (
        (trader_starting_equity + trader_pnl - trader_starting_equity) / trader_starting_equity
    )

    return MirrorReplay(
        allocation_usd=allocation_usd,
        mirror_ratio=ratio,
        ending_investor_equity=ending_investor_equity,
        total_return=investor_total_return,
        total_pnl_investor=investor_pnl,
        trader_total_return=trader_total_return,
        trades=mirror_trades,
        curve=curve,
    )
