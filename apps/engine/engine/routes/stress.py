"""Stress Lab HTTP surface.

GET  /stress/regimes              — list available regime ids
POST /stress/run                  — run a simulation for (trader, regime),
                                    cached by (trader, regime, chain_root)

All endpoints are public reads: the chain itself is public, so the
behavioral simulation derived from it is too. The expensive part is the
sim itself, which is rate-limit-budgeted by the cache (re-asks for the
same input are cheap DB reads).
"""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Any

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select

from sqlalchemy.orm import Session

from engine.db import (
    RegimeRow,
    StrategyDNARow,
    StressReportRow,
    TradeRow,
    TraderProfileRow,
    get_session,
)
from engine.stress import derive_dna, simulate
from engine.stress.regimes import REGIMES, get_regime, list_regimes
from engine.verification import GENESIS_HASH, Trade, TradeSide, build_chain

router = APIRouter(prefix="/stress", tags=["stress"])


def _ensure_aware(dt: datetime) -> datetime:
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=UTC)


def _ensure_regimes_seeded(session: Session) -> None:
    """Idempotently mirror the in-code REGIMES registry into the regimes
    table. The Python registry is the source of truth; the DB row exists
    so stress_reports can FK to it cleanly and so an admin can audit the
    regime catalog without grep-ing the codebase.

    Called lazily at the start of /stress/run rather than at engine boot
    because boot-time DB writes complicate test isolation and don't have
    the operator's eyeballs on them.
    """
    # session.scalars(select(RegimeRow.id)) yields plain id strings,
    # not RegimeRow instances — collect them directly.
    existing_ids: set[str] = set(session.scalars(select(RegimeRow.id)).all())
    now = datetime.now(UTC)
    for spec in REGIMES.values():
        if spec.id in existing_ids:
            continue
        session.add(
            RegimeRow(
                id=spec.id,
                name=spec.name,
                description=spec.description,
                params_json={"flavor": spec.flavor},
                curated=True,
                created_at=now,
            )
        )
    session.flush()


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


# ---- /stress/regimes ------------------------------------------------------


class RegimeOut(BaseModel):
    id: str
    name: str
    description: str
    flavor: str


@router.get("/regimes", response_model=list[RegimeOut])
def list_regimes_endpoint() -> list[RegimeOut]:
    return [
        RegimeOut(
            id=spec.id,
            name=spec.name,
            description=spec.description,
            flavor=spec.flavor,
        )
        for spec in list_regimes()
    ]


# ---- /stress/run -----------------------------------------------------------


class RunRequest(BaseModel):
    trader_slug: str = Field(min_length=1, max_length=80)
    regime_id: str = Field(min_length=1, max_length=64)
    path_count: int = Field(default=200, ge=10, le=1000)
    days: int = Field(default=252, ge=21, le=1260)
    base_seed: int = Field(default=0, ge=0, le=2**31 - 1)


class RunResponse(BaseModel):
    report_id: str
    cached: bool
    trader_slug: str
    regime_id: str
    chain_root: str
    path_count: int
    days: int
    results: dict[str, Any]
    summary: str
    generated_at: datetime


@router.post("/run", response_model=RunResponse)
def run_stress(body: RunRequest) -> RunResponse:
    """Run a behavioral stress simulation. Cached by (trader, regime, chain_root).

    The simulation itself takes a few seconds for 200 paths × 252 days; the
    cache is what makes this cheap on every subsequent profile-view.
    """
    regime = get_regime(body.regime_id)
    if regime is None:
        raise HTTPException(status_code=400, detail=f"unknown regime: {body.regime_id}")

    with get_session() as session:
        # Lazily ensure the regimes catalog mirrors what's in code, so the
        # stress_reports FK on regimeId is satisfiable on the first run.
        _ensure_regimes_seeded(session)

        trader = session.scalar(
            select(TraderProfileRow).where(TraderProfileRow.public_slug == body.trader_slug)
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
        if not rows:
            raise HTTPException(
                status_code=409,
                detail="trader has no trades; nothing to stress",
            )

        trades = [_trade_row_to_domain(r) for r in rows]
        chain = build_chain(trades, prev_root=GENESIS_HASH)
        chain_root = chain.root

        # Cache lookup. Same (trader, regime, chain_root) => same report row.
        existing = session.scalar(
            select(StressReportRow).where(
                (StressReportRow.trader_id == trader.id)
                & (StressReportRow.regime_id == body.regime_id)
                & (StressReportRow.chain_root_at_run == chain_root)
            )
        )
        if existing is not None:
            return RunResponse(
                report_id=existing.id,
                cached=True,
                trader_slug=body.trader_slug,
                regime_id=body.regime_id,
                chain_root=chain_root,
                path_count=existing.path_count,
                days=int(existing.results_json.get("days", body.days)),
                results=existing.results_json,
                summary=str(existing.results_json.get("summary", "")),
                generated_at=_ensure_aware(existing.generated_at),
            )

        # No cache hit — derive DNA, run sim, persist. We also persist the
        # DNA row so the report can FK to it (and so the web app can show
        # the DNA blob on the profile).
        dna = derive_dna(trades, body.trader_slug, chain_root)
        dna_row = session.scalar(
            select(StrategyDNARow).where(StrategyDNARow.trader_id == trader.id)
        )
        now = datetime.now(UTC)
        if dna_row is None:
            dna_row = StrategyDNARow(
                id=_cuid(),
                trader_id=trader.id,
                chain_root_at_gen=chain_root,
                dna_json=dna.to_dict(),
                generated_at=now,
            )
            session.add(dna_row)
            session.flush()
        elif dna_row.chain_root_at_gen != chain_root:
            # Chain extended since the DNA was generated — regenerate.
            dna_row.chain_root_at_gen = chain_root
            dna_row.dna_json = dna.to_dict()
            dna_row.generated_at = now
            session.flush()

        result = simulate(
            dna,
            regime,
            path_count=body.path_count,
            days=body.days,
            base_seed=body.base_seed,
        )

        report = StressReportRow(
            id=_cuid(),
            trader_id=trader.id,
            regime_id=body.regime_id,
            dna_id=dna_row.id,
            chain_root_at_run=chain_root,
            results_json=result.to_dict(),
            path_count=body.path_count,
            generated_at=now,
        )
        session.add(report)
        session.commit()

        return RunResponse(
            report_id=report.id,
            cached=False,
            trader_slug=body.trader_slug,
            regime_id=body.regime_id,
            chain_root=chain_root,
            path_count=body.path_count,
            days=body.days,
            results=result.to_dict(),
            summary=result.summary,
            generated_at=_ensure_aware(now),
        )


# ---- helpers ---------------------------------------------------------------

# Tiny cuid-ish: 24-char lowercase base36 hex slice of a 128-bit random.
# We can't reuse Prisma's cuid generator without importing JS; this is
# close-enough for primary keys and matches the column type/length.
import secrets


def _cuid() -> str:
    return "c" + secrets.token_hex(12)
