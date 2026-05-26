"""IBKR import endpoint.

POST /ibkr/import — fetch a list of executions for the configured account.

The endpoint is *stateless from the DB's perspective*: it returns trades to
the caller, which is expected to feed them into POST /chain/build and then
persist the resulting hashes itself (the same pipeline used for CSV uploads).
Splitting fetch from persist keeps the engine's responsibility narrow and
matches the rest of the architecture.

Auth: the same ENGINE_SHARED_SECRET used by /chain/build. The web's
/api/trader/ibkr-preview holds the secret server-side so the browser never
sees it.
"""

from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from typing import Annotated, Literal

from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel, Field

from engine.config import get_settings
from engine.ibkr import (
    IBKRBackendUnavailable,
    IBKRConnectError,
    get_ibkr_client,
)

router = APIRouter(prefix="/ibkr", tags=["ibkr"])


class ImportRequest(BaseModel):
    # Optional override; if not set we use IBKR_ACCOUNT or the first managed account.
    account_id: str | None = Field(default=None, max_length=64)
    # How many calendar days of history to pull. Clamped server-side.
    days: int = Field(default=90, ge=1, le=365 * 2)
    # Optional override; if unset we use IBKR_BACKEND. Useful for explicit demo flows
    # ("force mock even though sandbox is configured") but normal callers leave it null.
    backend: Literal["mock", "sandbox", "live"] | None = None


class ImportTrade(BaseModel):
    instrument: str
    side: Literal["buy", "sell"]
    qty: Decimal
    price: Decimal
    executed_at: datetime
    ibkr_exec_id: str
    ibkr_account: str


class ImportResponse(BaseModel):
    backend: Literal["mock", "sandbox", "live"]
    account_id: str
    trade_count: int
    trades: list[ImportTrade]


def _require_engine_secret(authorization: str | None) -> None:
    settings = get_settings()
    expected = f"Bearer {settings.engine_shared_secret}"
    if not authorization or authorization != expected:
        raise HTTPException(status_code=401, detail="invalid or missing engine secret")


@router.post("/import", response_model=ImportResponse)
def import_executions(
    body: ImportRequest,
    authorization: Annotated[str | None, Header()] = None,
) -> ImportResponse:
    _require_engine_secret(authorization)

    try:
        client = get_ibkr_client(backend_override=body.backend)
    except IBKRBackendUnavailable as e:
        raise HTTPException(status_code=503, detail=str(e)) from e

    try:
        result = client.import_executions(account_id=body.account_id, days=body.days)
    except IBKRBackendUnavailable as e:
        # E.g. sandbox requested but ib_async missing.
        raise HTTPException(status_code=503, detail=str(e)) from e
    except IBKRConnectError as e:
        # TWS / Gateway unreachable. 502 — upstream failure.
        raise HTTPException(status_code=502, detail=str(e)) from e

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
                ibkr_exec_id=t.ibkr_exec_id,
                ibkr_account=t.ibkr_account,
            )
            for t in result.trades
        ],
    )
