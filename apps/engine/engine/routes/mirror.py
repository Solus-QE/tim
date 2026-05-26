"""Mirror simulation endpoint.

Given a trader slug + an investor allocation amount, return the projected
investor-side equity curve and per-trade mirror ledger. Stateless: caller
persists nothing here. The DB read is just to fetch the trader's verified
trades — the simulation itself is pure compute.
"""

from __future__ import annotations

from datetime import UTC, datetime
from decimal import Decimal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from sqlalchemy import select

from engine.db import TradeRow, TraderProfileRow, get_session
from engine.mirror import replay_for_investor
from engine.verification.hash_chain import Trade, TradeSide

router = APIRouter(prefix="/mirror", tags=["mirror"])


def _ensure_aware(dt: datetime) -> datetime:
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=UTC)


def _trade_row_to_domain(row: TradeRow) -> Trade:
    return Trade(
        instrument=row.instrument,
        side=TradeSide(row.side.value),
        qty=row.qty,
        price=row.price,
        executed_at=_ensure_aware(row.executed_at),
        ibkr_exec_id=row.ibkr_exec_id,
        ibkr_account=row.ibkr_account,
    )


class MirrorTradeOut(BaseModel):
    chain_index: int
    instrument: str
    side: TradeSide
    trader_qty: Decimal
    investor_qty: Decimal
    price: Decimal
    executed_at: datetime
    realized_pnl_investor: Decimal


class MirrorPointOut(BaseModel):
    at: datetime
    trader_equity: Decimal
    investor_equity: Decimal
    cumulative_pnl_investor: Decimal


class MirrorReplayResponse(BaseModel):
    trader_slug: str
    trader_starting_equity: Decimal
    allocation_usd: Decimal
    mirror_ratio: Decimal
    ending_investor_equity: Decimal
    total_return: Decimal
    total_pnl_investor: Decimal
    trader_total_return: Decimal
    trades: list[MirrorTradeOut]
    curve: list[MirrorPointOut]


@router.get("/{trader_slug}", response_model=MirrorReplayResponse)
def mirror_replay(trader_slug: str, allocation_usd: float = 50_000.0) -> MirrorReplayResponse:
    """Project the investor's account if they had mirrored this trader.

    Query param `allocation_usd` (default $50K, must be positive).

    Public on purpose: the read-only "what-if" simulation is a sales surface,
    not a money-moving one. Investors should be able to model this freely.
    """
    if allocation_usd <= 0:
        raise HTTPException(status_code=400, detail="allocation_usd must be positive")

    with get_session() as session:
        trader = session.scalar(
            select(TraderProfileRow).where(TraderProfileRow.public_slug == trader_slug)
        )
        if trader is None:
            raise HTTPException(status_code=404, detail="trader not found")

        rows = (
            session.scalars(
                select(TradeRow)
                .where(TradeRow.trader_id == trader.id)
                .order_by(TradeRow.chain_index.asc())
            )
            .all()
        )
        trades = [_trade_row_to_domain(r) for r in rows]

    replay = replay_for_investor(trades, Decimal(str(allocation_usd)))

    return MirrorReplayResponse(
        trader_slug=trader_slug,
        trader_starting_equity=Decimal("100000"),
        allocation_usd=replay.allocation_usd,
        mirror_ratio=replay.mirror_ratio,
        ending_investor_equity=replay.ending_investor_equity,
        total_return=replay.total_return,
        total_pnl_investor=replay.total_pnl_investor,
        trader_total_return=replay.trader_total_return,
        trades=[
            MirrorTradeOut(
                chain_index=t.chain_index,
                instrument=t.instrument,
                side=t.side,
                trader_qty=t.trader_qty,
                investor_qty=t.investor_qty,
                price=t.price,
                executed_at=t.executed_at,
                realized_pnl_investor=t.realized_pnl_investor,
            )
            for t in replay.trades
        ],
        curve=[
            MirrorPointOut(
                at=p.at,
                trader_equity=p.trader_equity,
                investor_equity=p.investor_equity,
                cumulative_pnl_investor=p.cumulative_pnl_investor,
            )
            for p in replay.curve
        ],
    )
