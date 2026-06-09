"""Pure-compute chain endpoints.

The engine here is stateless: given a list of trades, return the hashes,
the root, and a fresh OpenTimestamps proof. The caller (Next.js app)
persists the result. This split keeps the engine's responsibility narrow
and makes it cheap to scale horizontally later.
"""

from __future__ import annotations

import re
from datetime import datetime
from decimal import Decimal, InvalidOperation
from typing import Annotated

from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel, Field, field_validator

from engine.analytics import compute_metrics
from engine.routes._auth import require_engine_secret
from engine.verification import (
    GENESIS_HASH,
    Trade,
    TradeSide,
    build_chain,
)
from engine.verification.anchor import anchor_root

router = APIRouter(prefix="/chain", tags=["chain"])

# A SHA-256 root is exactly 64 hex chars. Use a strict, anchored pattern rather
# than int(prev_root, 16), which also accepts a leading +/- sign and surrounding
# whitespace ("int(' -ff', 16)" succeeds) — those are not valid roots.
_PREV_ROOT_RE = re.compile(r"^[0-9a-fA-F]{64}$")


class TradeInput(BaseModel):
    instrument: str = Field(min_length=1, max_length=32)
    side: TradeSide
    qty: Decimal
    price: Decimal
    executed_at: datetime
    alpaca_exec_id: str | None = None
    alpaca_account: str | None = None

    @field_validator("qty", "price", mode="before")
    @classmethod
    def _coerce_decimal(cls, v: object) -> Decimal:
        if isinstance(v, Decimal):
            return v
        if isinstance(v, (int, float, str)):
            try:
                return Decimal(str(v))
            except InvalidOperation as e:
                raise ValueError(f"invalid decimal: {v!r}") from e
        raise ValueError(f"unsupported type for decimal: {type(v).__name__}")


# Upper bound on the trade list any one /chain/build call can carry.
# The trader-onboarding schema caps `expectedTradeCount` at 10,000 already;
# we mirror that limit here so anyone with the engine secret can't push a
# multi-million-trade list straight into compute.
_MAX_CHAIN_BUILD_TRADES = 10_000


class BuildChainRequest(BaseModel):
    trades: list[TradeInput] = Field(max_length=_MAX_CHAIN_BUILD_TRADES)
    prev_root: str = Field(default=GENESIS_HASH, min_length=64, max_length=64)


class BuildChainHash(BaseModel):
    chain_index: int
    prev_hash: str
    hash: str


class BuildChainMetrics(BaseModel):
    total_return: Decimal
    monthly_return: Decimal | None
    sharpe: Decimal | None
    sortino: Decimal | None
    max_drawdown: Decimal
    win_rate: Decimal | None
    ending_equity: Decimal
    trade_count: int


class BuildChainResponse(BaseModel):
    chain_length: int
    root_hash: str
    hashes: list[BuildChainHash]
    metrics: BuildChainMetrics
    anchor_proof_b64: str
    anchor_confirmed: bool


@router.post("/build", response_model=BuildChainResponse)
def build_chain_endpoint(
    body: BuildChainRequest,
    authorization: Annotated[str | None, Header()] = None,
) -> BuildChainResponse:
    """Compute the hash chain + metrics + anchor for a list of trades.

    Stateless: the caller persists. We do not write to the DB here.
    """
    require_engine_secret(authorization)

    if not body.trades:
        raise HTTPException(status_code=400, detail="trades must be non-empty")

    # prev_root must be a hex SHA-256. The Pydantic length cap alone would let
    # `"g" * 64` through; the hex shape is what makes hash_trade() safe.
    if not _PREV_ROOT_RE.match(body.prev_root):
        raise HTTPException(status_code=400, detail="prev_root must be hex")

    # Trades must be sorted by (executed_at, alpaca_exec_id) — matches the
    # canonical ordering documented in hash_chain.py. Secondary key by exec_id
    # (a globally unique Alpaca fill id) is what makes the chain root stable
    # across input orderings; original-index would let the same set of fills
    # hash to different roots depending on which order the caller submitted
    # them. Empty exec_id sorts before non-empty (rare; CSV uploads).
    sorted_trades = sorted(
        enumerate(body.trades),
        key=lambda pair: (pair[1].executed_at, pair[1].alpaca_exec_id or "", pair[0]),
    )

    domain_trades: list[Trade] = []
    for _, t in sorted_trades:
        try:
            domain_trades.append(
                Trade(
                    instrument=t.instrument,
                    side=t.side,
                    qty=t.qty,
                    price=t.price,
                    executed_at=t.executed_at,
                    alpaca_exec_id=t.alpaca_exec_id,
                    alpaca_account=t.alpaca_account,
                )
            )
        except ValueError as e:
            raise HTTPException(status_code=400, detail=f"invalid trade: {e}") from e

    chain = build_chain(domain_trades, prev_root=body.prev_root)
    metrics = compute_metrics(domain_trades)
    proof = anchor_root(chain.root)

    hashes = [
        BuildChainHash(
            chain_index=i,
            prev_hash=(chain.hashes[i - 1] if i > 0 else body.prev_root),
            hash=h,
        )
        for i, h in enumerate(chain.hashes)
    ]

    return BuildChainResponse(
        chain_length=chain.length,
        root_hash=chain.root,
        hashes=hashes,
        metrics=BuildChainMetrics(
            total_return=metrics.total_return,
            monthly_return=metrics.monthly_return,
            sharpe=metrics.sharpe,
            sortino=metrics.sortino,
            max_drawdown=metrics.max_drawdown,
            win_rate=metrics.win_rate,
            ending_equity=metrics.ending_equity,
            trade_count=metrics.trade_count,
        ),
        anchor_proof_b64=proof.proof_b64,
        anchor_confirmed=proof.confirmed,
    )
