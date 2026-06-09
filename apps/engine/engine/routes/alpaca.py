"""Alpaca import endpoint.

POST /alpaca/import — fetch a list of executions for the configured account.

The endpoint is *stateless from the DB's perspective*: it returns trades to
the caller, which is expected to feed them into POST /chain/build and then
persist the resulting hashes itself. Splitting fetch from persist keeps the
engine's responsibility narrow and matches the rest of the architecture.

Auth: the same ENGINE_SHARED_SECRET used by /chain/build. The web's
/api/trader/alpaca-preview holds the secret server-side so the browser never
sees it.
"""

from __future__ import annotations

import logging
from datetime import datetime
from decimal import Decimal
from typing import Annotated, Literal

from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel, Field

from engine.alpaca import (
    AlpacaBackendUnavailable,
    AlpacaConnectError,
    get_alpaca_client,
)
from engine.routes._auth import require_engine_secret

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/alpaca", tags=["alpaca"])


class ImportRequest(BaseModel):
    # Optional override; if not set we use ALPACA_ACCOUNT or the account
    # reported by GET /v2/account.
    account_id: str | None = Field(default=None, max_length=64)
    # How many calendar days of history to pull. Clamped server-side.
    days: int = Field(default=90, ge=1, le=365 * 2)
    # Optional override; if unset we use ALPACA_BACKEND. Useful for explicit demo
    # flows ("force mock even though paper is configured") but normal callers
    # leave it null.
    backend: Literal["mock", "paper", "live"] | None = None


class ImportTrade(BaseModel):
    instrument: str
    side: Literal["buy", "sell"]
    qty: Decimal
    price: Decimal
    executed_at: datetime
    alpaca_exec_id: str
    alpaca_account: str


class ImportResponse(BaseModel):
    backend: Literal["mock", "paper", "live"]
    account_id: str
    trade_count: int
    trades: list[ImportTrade]


@router.post("/import", response_model=ImportResponse)
def import_executions(
    body: ImportRequest,
    authorization: Annotated[str | None, Header()] = None,
) -> ImportResponse:
    require_engine_secret(authorization)

    try:
        client = get_alpaca_client(backend_override=body.backend)
    except AlpacaBackendUnavailable as e:
        raise HTTPException(status_code=503, detail=str(e)) from e

    try:
        result = client.import_executions(account_id=body.account_id, days=body.days)
    except AlpacaBackendUnavailable as e:
        # E.g. paper/live requested but API credentials missing.
        raise HTTPException(status_code=503, detail=str(e)) from e
    except AlpacaConnectError as e:
        # Alpaca REST API unreachable / returned an error. 502 — upstream failure.
        # Log the detail (which includes the upstream host + transport internals)
        # server-side only; return a generic message so we don't disclose the
        # broker host or proxy internals to the caller.
        logger.warning("Alpaca import failed: %s", e)
        raise HTTPException(
            status_code=502, detail="upstream broker unavailable"
        ) from e

    return ImportResponse(
        backend=result.backend,
        account_id=result.account_id,
        trade_count=len(result.trades),
        trades=[
            ImportTrade(
                instrument=t.instrument,
                side=t.side,
                qty=t.qty,
                price=t.price,
                executed_at=t.executed_at,
                alpaca_exec_id=t.alpaca_exec_id,
                alpaca_account=t.alpaca_account,
            )
            for t in result.trades
        ],
    )
