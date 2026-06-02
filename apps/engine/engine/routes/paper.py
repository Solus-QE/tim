"""Paper-trading order endpoint (Phase 1). PAPER ONLY.

POST /paper/order - fill a trader's paper order at a simulated mark and scale it
into every active investor mirror account. The route reads the ledger and the
active mirrors, computes the new fills (pure, deterministic), and returns them
for the web BFF to persist. The engine never writes paper rows itself - web owns
DB writes (architecture.md). Order placement is refused outright on the `live`
Alpaca backend; only `mock` (default) and real Alpaca `paper` ever fill.
"""

from __future__ import annotations

import re
from decimal import Decimal, InvalidOperation
from typing import Annotated, Literal

from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select

from engine.config import get_settings
from engine.db import (
    PaperAccountKind,
    PaperAccountRow,
    PaperAccountStatus,
    PaperFillRow,
    TraderProfileRow,
    get_session,
)
from engine.paper import OversellError, PaperFillResult, compute_order
from engine.routes._auth import require_engine_secret
from engine.routes._validate import validate_trader_slug
from engine.verification import TradeSide

router = APIRouter(prefix="/paper", tags=["paper"])

_SYMBOL_RE = re.compile(r"^[A-Z][A-Z0-9.]{0,11}$")
# Cap a single paper order. Generous (fake money) but bounded so a bad input
# can't blow up Decimal math or the derived equity curves.
_MAX_ORDER_QTY = Decimal("10000000")


class PaperOrderRequest(BaseModel):
    trader_slug: str = Field(min_length=1, max_length=80)
    symbol: str = Field(min_length=1, max_length=12)
    side: TradeSide
    qty: Decimal

    @field_validator("qty", mode="before")
    @classmethod
    def _coerce_qty(cls, v: object) -> Decimal:
        if isinstance(v, Decimal):
            return v
        if isinstance(v, (int, float, str)):
            try:
                return Decimal(str(v))
            except InvalidOperation as e:
                raise ValueError(f"invalid qty: {v!r}") from e
        raise ValueError(f"unsupported qty type: {type(v).__name__}")


class PaperFillOut(BaseModel):
    account_id: str
    symbol: str
    side: TradeSide
    qty: Decimal
    price: Decimal
    realized_pnl_usd: Decimal


class PaperOrderResponse(BaseModel):
    trader_slug: str
    symbol: str
    side: TradeSide
    fill_price: Decimal
    # Where the fill came from: deterministic in-engine mock, or a real Alpaca
    # paper order. Never "live" - that backend is refused below.
    source: Literal["mock", "paper"]
    trader_fill: PaperFillOut
    mirror_fills: list[PaperFillOut]
    mirror_count: int


def _to_out(fill: PaperFillResult) -> PaperFillOut:
    return PaperFillOut(
        account_id=fill.account_id,
        symbol=fill.symbol,
        side=TradeSide(fill.side),
        qty=fill.qty,
        price=fill.price,
        realized_pnl_usd=fill.realized_pnl_usd,
    )


@router.post("/order", response_model=PaperOrderResponse)
def place_paper_order(
    body: PaperOrderRequest,
    authorization: Annotated[str | None, Header()] = None,
) -> PaperOrderResponse:
    """Fill a trader's paper order and mirror it into active investor accounts."""
    require_engine_secret(authorization)

    # PAPER ONLY. Order placement is mock (default) or real Alpaca *paper*; the
    # live backend never places an order from this service.
    settings = get_settings()
    backend = (settings.alpaca_backend or "mock").lower().strip()
    if backend == "live":
        raise HTTPException(
            status_code=403,
            detail="paper order placement is disabled on the live backend",
        )
    source: Literal["mock", "paper"] = "paper" if backend == "paper" else "mock"

    validate_trader_slug(body.trader_slug)
    symbol = body.symbol.strip().upper()
    if not _SYMBOL_RE.match(symbol):
        raise HTTPException(status_code=400, detail="invalid symbol")
    if body.qty <= 0:
        raise HTTPException(status_code=400, detail="qty must be positive")
    if body.qty > _MAX_ORDER_QTY:
        raise HTTPException(status_code=400, detail="qty exceeds the paper order cap")

    with get_session() as session:
        trader = session.scalar(
            select(TraderProfileRow).where(TraderProfileRow.public_slug == body.trader_slug)
        )
        if trader is None:
            raise HTTPException(status_code=404, detail="trader not found")

        desk = session.scalar(
            select(PaperAccountRow).where(
                (PaperAccountRow.trader_id == trader.id)
                & (PaperAccountRow.kind == PaperAccountKind.TRADER)
            )
        )
        if desk is None:
            raise HTTPException(status_code=409, detail="this trader has no paper desk yet")

        fill_rows = (
            session.scalars(
                select(PaperFillRow)
                .where(PaperFillRow.account_id == desk.id)
                .order_by(PaperFillRow.filled_at.asc(), PaperFillRow.created_at.asc())
            )
            .all()
        )
        desk_fills = [(r.symbol, r.side.value, r.qty, r.price) for r in fill_rows]

        mirror_rows = (
            session.scalars(
                select(PaperAccountRow).where(
                    (PaperAccountRow.trader_id == trader.id)
                    & (PaperAccountRow.kind == PaperAccountKind.INVESTOR)
                    & (PaperAccountRow.status == PaperAccountStatus.ACTIVE)
                )
            )
            .all()
        )
        mirrors = [(m.id, m.starting_equity_usd) for m in mirror_rows]
        # Capture scalar attrs before the session closes (they expire on commit).
        desk_id = desk.id
        desk_start = desk.starting_equity_usd

    # Pure, deterministic compute outside the session - the route persists
    # nothing; the web BFF writes the returned fills.
    try:
        result = compute_order(
            symbol=symbol,
            side=body.side.value,
            qty=body.qty,
            desk_account_id=desk_id,
            desk_starting_equity=desk_start,
            desk_fills=desk_fills,
            mirrors=mirrors,
        )
    except OversellError as e:
        raise HTTPException(status_code=409, detail=str(e)) from e

    return PaperOrderResponse(
        trader_slug=body.trader_slug,
        symbol=symbol,
        side=body.side,
        fill_price=result.fill_price,
        source=source,
        trader_fill=_to_out(result.trader_fill),
        mirror_fills=[_to_out(f) for f in result.mirror_fills],
        mirror_count=len(result.mirror_fills),
    )
