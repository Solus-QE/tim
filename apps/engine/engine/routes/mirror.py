"""Mirror simulation endpoint.

Given a trader slug + an investor allocation amount, return the projected
investor-side equity curve and per-trade mirror ledger. Stateless: caller
persists nothing here. The DB read is just to fetch the trader's verified
trades — the simulation itself is pure compute.
"""

from __future__ import annotations

import math
from datetime import UTC, datetime
from decimal import Decimal

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel
from sqlalchemy import select

from engine.db import TradeRow, TraderProfileRow, get_session
from engine.mirror import high_watermark_fee, replay_for_investor
from engine.routes._rate_limit import rate_limit
from engine.routes._validate import validate_trader_slug
from engine.verification.hash_chain import Trade, TradeSide

router = APIRouter(prefix="/mirror", tags=["mirror"])

# Upper bound on the allocation a mirror simulation can model. The figure is
# deliberately huge ($1T) so the legitimate UI is never blocked while
# refusing inputs designed to cause `Decimal` overflow / runaway compute.
_MAX_ALLOCATION_USD = 1_000_000_000_000.0
# Lower bound on the allocation. A merely-positive allocation passes `<= 0` but
# a sub-microdollar amount quantizes every mirrored position to 0 shares (the
# replay rounds investor_qty to 8dp) while the curve still reports the full
# allocation as "invested" — a curve that says you deployed capital you didn't.
# $1 is the smallest allocation at which mirroring is meaningful at any sane
# trader equity / price. The web UI already enforces a $1000 floor; this guards
# the public endpoint, which the UI floor does not reach. Mirrors the
# allocation<=0 / NaN / Inf checks in style (400, same surface).
_MIN_ALLOCATION_USD = 1.0
# The trader-slug path param is bounded + shape-checked by
# engine.routes._validate.validate_trader_slug (the DB column is String(80)).


def _ensure_aware(dt: datetime) -> datetime:
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=UTC)


def _trade_row_to_domain(row: TradeRow) -> Trade:
    return Trade(
        instrument=row.instrument,
        side=TradeSide(row.side.value),
        qty=row.qty,
        price=row.price,
        executed_at=_ensure_aware(row.executed_at),
        alpaca_exec_id=row.alpaca_exec_id,
        alpaca_account=row.alpaca_account,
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
    # Investor equity after the high-watermark performance fee, and the
    # running high-watermark the fee is assessed against.
    investor_equity_net: Decimal
    high_watermark: Decimal


class MirrorReplayResponse(BaseModel):
    trader_slug: str
    trader_starting_equity: Decimal
    allocation_usd: Decimal
    mirror_ratio: Decimal
    ending_investor_equity: Decimal
    total_return: Decimal
    total_pnl_investor: Decimal
    trader_total_return: Decimal
    # High-watermark performance fee (simulated, display-only — no money moves).
    performance_fee_share: Decimal
    total_performance_fee: Decimal
    net_ending_equity: Decimal
    net_total_return: Decimal
    effective_fee_rate: Decimal
    trades: list[MirrorTradeOut]
    curve: list[MirrorPointOut]


@router.get("/{trader_slug}", response_model=MirrorReplayResponse)
def mirror_replay(
    request: Request,
    trader_slug: str,
    allocation_usd: float = 50_000.0,
) -> MirrorReplayResponse:
    """Project the investor's account if they had mirrored this trader.

    Query param `allocation_usd` (default $50K, must be positive and finite).

    Public on purpose: the read-only "what-if" simulation is a sales surface,
    not a money-moving one. Investors should be able to model this freely.
    """
    # Generous limit: legitimate browsing reruns the sim a few times per page,
    # not 120 times a minute from one IP.
    rate_limit(request, bucket="mirror:replay", limit=120, window_s=60)
    # Bound + shape-check the slug. FastAPI doesn't enforce path-param length or
    # charset by default; we enforce the same `^[a-z0-9-]+$` slug shape the web
    # BFF guarantees so a multi-MB or malformed path-param can never reach
    # Postgres (defense-in-depth; the query is already parameterised).
    validate_trader_slug(trader_slug)

    # Float-validation goes before the `<=` check because NaN comparisons are
    # always False, so a NaN input would otherwise silently pass `<= 0`.
    # Infinity passes `<= 0` too. Both can crash downstream Decimal math.
    if not math.isfinite(allocation_usd):
        raise HTTPException(status_code=400, detail="allocation_usd must be a finite number")
    if allocation_usd <= 0:
        raise HTTPException(status_code=400, detail="allocation_usd must be positive")
    if allocation_usd < _MIN_ALLOCATION_USD:
        raise HTTPException(
            status_code=400,
            detail=f"allocation_usd must be at least ${_MIN_ALLOCATION_USD:,.0f}",
        )
    if allocation_usd > _MAX_ALLOCATION_USD:
        raise HTTPException(
            status_code=400,
            detail=f"allocation_usd exceeds the simulation cap of ${_MAX_ALLOCATION_USD:,.0f}",
        )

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
        # Capture the fee rate inside the session — ORM attributes expire on
        # commit, so reading it after the `with` block would raise.
        fee_share = trader.performance_fee_share

    replay = replay_for_investor(trades, Decimal(str(allocation_usd)))
    # Project the high-watermark performance fee over the investor's gross
    # equity curve. Display only; the chain and the mirror are unchanged.
    fee = high_watermark_fee(
        [p.investor_equity for p in replay.curve],
        fee_share=fee_share,
        starting_equity=replay.allocation_usd,
    )

    return MirrorReplayResponse(
        trader_slug=trader_slug,
        trader_starting_equity=Decimal("100000"),
        allocation_usd=replay.allocation_usd,
        mirror_ratio=replay.mirror_ratio,
        ending_investor_equity=replay.ending_investor_equity,
        total_return=replay.total_return,
        total_pnl_investor=replay.total_pnl_investor,
        trader_total_return=replay.trader_total_return,
        performance_fee_share=fee.fee_share,
        total_performance_fee=fee.total_fee,
        net_ending_equity=fee.net_ending_equity,
        net_total_return=fee.net_return,
        effective_fee_rate=fee.effective_fee_rate,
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
                investor_equity_net=fp.net_equity,
                high_watermark=fp.high_watermark,
            )
            for p, fp in zip(replay.curve, fee.points, strict=True)
        ],
    )
