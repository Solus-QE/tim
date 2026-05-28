"""Public verification endpoints.

These let the Next.js app (and, optionally, third-party verifiers) re-derive
a trader's chain from the database and confirm it matches the published
root. Nothing here writes. Public by design - the whole point is that
anyone can verify.
"""

from __future__ import annotations

from datetime import UTC, datetime
from decimal import Decimal

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel
from sqlalchemy import select

from engine.db import TradeRow, TraderProfileRow, VerificationAnchorRow, get_session
from engine.routes._rate_limit import rate_limit
from engine.verification import (
    GENESIS_HASH,
    Trade,
    TradeSide,
    build_chain,
    verify_chain,
)

router = APIRouter(prefix="/verify", tags=["verification"])


def _ensure_aware(dt: datetime) -> datetime:
    """Coerce naive datetimes to UTC.

    Postgres stores all timestamps in UTC internally. Whether SQLAlchemy
    returns them as tz-aware or naive depends on the column type
    (timestamp vs timestamptz) and the driver. Our schema uses
    @db.Timestamptz(6) so we should always get aware datetimes; this
    coercion is defensive for legacy rows and for any future schema drift.
    """
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=UTC)


class VerifiedTrade(BaseModel):
    chain_index: int
    instrument: str
    side: TradeSide
    qty: Decimal
    price: Decimal
    executed_at: datetime
    hash: str


class VerifyResponse(BaseModel):
    trader_slug: str
    is_valid: bool
    chain_length: int
    root_hash: str
    first_mismatch_index: int | None
    latest_anchor: dict | None
    trades: list[VerifiedTrade]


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


@router.get("/{trader_slug}", response_model=VerifyResponse)
def verify_trader(request: Request, trader_slug: str) -> VerifyResponse:
    """Re-derive the chain for `trader_slug` and check it against stored hashes.

    Response includes the trade list (so a curious verifier can re-hash
    independently) and the latest anchor (so they can independently check
    the OpenTimestamps proof).
    """
    # Public verification: independently re-derivable is the whole point, but
    # we still cap volume so a single client can't pin the engine scraping
    # every trader's full chain in a loop.
    rate_limit(request, bucket="verify:trader", limit=120, window_s=60)
    # Bound the path-param length explicitly. The DB column is 80 chars;
    # FastAPI doesn't enforce path-param length on its own, and we don't
    # want a multi-megabyte slug ever reaching Postgres.
    if not trader_slug or len(trader_slug) > 80:
        raise HTTPException(status_code=400, detail="trader_slug missing or too long")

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
        expected_hashes = [r.hash for r in rows]
        is_valid, mismatch = verify_chain(trades, expected_hashes, prev_root=GENESIS_HASH)
        chain = build_chain(trades)

        latest_anchor_row = session.scalar(
            select(VerificationAnchorRow)
            .where(VerificationAnchorRow.trader_id == trader.id)
            .order_by(VerificationAnchorRow.anchored_at.desc())
            .limit(1)
        )

        latest_anchor = None
        if latest_anchor_row is not None:
            latest_anchor = {
                "root_hash": latest_anchor_row.root_hash,
                "trade_range_start": latest_anchor_row.trade_range_start,
                "trade_range_end": latest_anchor_row.trade_range_end,
                "anchored_at": _ensure_aware(latest_anchor_row.anchored_at).isoformat(),
                "confirmed": latest_anchor_row.confirmed,
            }

        return VerifyResponse(
            trader_slug=trader_slug,
            is_valid=is_valid,
            chain_length=chain.length,
            root_hash=chain.root,
            first_mismatch_index=mismatch,
            latest_anchor=latest_anchor,
            trades=[
                VerifiedTrade(
                    chain_index=row.chain_index,
                    instrument=row.instrument,
                    side=TradeSide(row.side.value),
                    qty=row.qty,
                    price=row.price,
                    executed_at=_ensure_aware(row.executed_at),
                    hash=row.hash,
                )
                for row in rows
            ],
        )
