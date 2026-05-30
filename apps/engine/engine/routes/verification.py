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
from engine.routes._validate import validate_trader_slug
from engine.verification import (
    GENESIS_HASH,
    Trade,
    TradeSide,
    build_chain,
    verify_chain,
)
from engine.verification.anchor import evaluate_anchor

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
    # Whether the most-recent anchor still commits to the freshly recomputed
    # root. None when the trader has no anchor yet; False means the chain was
    # rewritten after it was anchored (see verify_trader).
    anchor_root_match: bool | None = None
    anchor_status: str | None = None
    anchor_bitcoin_height: int | None = None
    trades: list[VerifiedTrade]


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
    # Bound + shape-check the path param. The DB column is 80 chars and FastAPI
    # doesn't enforce path-param length or charset on its own; we enforce the
    # same `^[a-z0-9-]+$` slug shape the web BFF guarantees so a malformed slug
    # never reaches Postgres (defense-in-depth; the query is already bound).
    validate_trader_slug(trader_slug)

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
        chain_valid, mismatch = verify_chain(trades, expected_hashes, prev_root=GENESIS_HASH)
        chain = build_chain(trades)

        latest_anchor_row = session.scalar(
            select(VerificationAnchorRow)
            .where(VerificationAnchorRow.trader_id == trader.id)
            .order_by(VerificationAnchorRow.anchored_at.desc())
            .limit(1)
        )

        # Defend against a full, self-consistent DB rewrite. verify_chain only
        # proves the stored hashes are internally consistent: an attacker who
        # rewrites every trade AND recomputes a fresh consistent hash per row
        # would still pass it. The anchor closes that hole -- the recomputed
        # root must equal the previously-anchored root, and the stored
        # OpenTimestamps proof must actually commit to that root. Once the
        # anchor is Bitcoin-confirmed, the attacker can't forge a proof for the
        # rewritten root. With no anchor yet we fall back to chain-internal
        # validity only.
        anchor_root_match: bool | None = None
        anchor_status: str | None = None
        anchor_bitcoin_height: int | None = None
        latest_anchor = None
        if latest_anchor_row is not None:
            check = evaluate_anchor(
                latest_anchor_row.root_hash,
                chain.root,
                latest_anchor_row.ots_proof,
                latest_anchor_row.confirmed,
            )
            anchor_root_match = check.root_match
            anchor_status = check.status
            anchor_bitcoin_height = check.bitcoin_height
            latest_anchor = {
                "root_hash": latest_anchor_row.root_hash,
                "trade_range_start": latest_anchor_row.trade_range_start,
                "trade_range_end": latest_anchor_row.trade_range_end,
                "anchored_at": _ensure_aware(latest_anchor_row.anchored_at).isoformat(),
                "confirmed": latest_anchor_row.confirmed,
                "status": anchor_status,
                "bitcoin_height": anchor_bitcoin_height,
                "root_matches_chain": anchor_root_match,
            }

        # Valid = chain recomputes consistently AND (no anchor, or the anchor
        # still commits to the recomputed root).
        is_valid = chain_valid and anchor_root_match is not False

        return VerifyResponse(
            trader_slug=trader_slug,
            is_valid=is_valid,
            chain_length=chain.length,
            root_hash=chain.root,
            first_mismatch_index=mismatch,
            latest_anchor=latest_anchor,
            anchor_root_match=anchor_root_match,
            anchor_status=anchor_status,
            anchor_bitcoin_height=anchor_bitcoin_height,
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
