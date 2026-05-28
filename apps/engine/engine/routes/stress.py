"""Stress Lab v2 HTTP surface.

  GET  /stress/regimes              — list available regime paths
  POST /stress/run                  — run a behavioral simulation, cached
                                       by (trader, regime, chain_root)
  POST /stress/interview            — ask the policy how it would react
                                       to a hypothetical market move

Public reads. The chain itself is public, so the behavioral simulation
derived from it is too. The expensive part is the simulation; the cache
on `stress_reports` makes re-views cheap.
"""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Any

from fastapi import APIRouter, HTTPException, Request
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
from engine.routes._rate_limit import rate_limit
from engine.stress import (
    BehaviorPolicy,
    MarketState,
    decide_action,
    derive_dna,
    derive_trailing_metrics,
    evaluate_panel,
    get_path,
    list_paths,
    simulate,
)
from engine.verification import GENESIS_HASH, Trade, TradeSide, build_chain

router = APIRouter(prefix="/stress", tags=["stress"])


def _ensure_aware(dt: datetime) -> datetime:
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=UTC)


def _ensure_regimes_seeded(session: Session) -> None:
    """Idempotently mirror the in-code path registry into the regimes table.

    The Python registry is the source of truth; the DB row exists so
    stress_reports can FK to it cleanly and admins can audit the catalog
    without grep-ing source.
    """
    existing_ids: set[str] = set(session.scalars(select(RegimeRow.id)).all())
    now = datetime.now(UTC)
    for path in list_paths():
        if path.regime_id in existing_ids:
            continue
        session.add(
            RegimeRow(
                id=path.regime_id,
                name=path.name,
                description=path.description,
                params_json={
                    "flavor": path.flavor,
                    "days": path.days,
                    "annotation_count": len(path.annotations),
                },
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


def _trader_actual_curve(trades: list[Trade], start_equity: float = 100_000.0) -> list[float]:
    """Compute the trader's realized equity curve from their verified trades.

    FIFO P&L per instrument; same math the public profile page uses to draw
    the recorded equity curve. Returned as a parallel array so the UI can
    overlay it on the simulated curve.
    """
    open_lots: dict[str, list[tuple[float, float]]] = {}
    cumulative_pnl = 0.0
    points: list[float] = [start_equity]
    for t in trades:
        qty = float(t.qty)
        price = float(t.price)
        lots = open_lots.setdefault(t.instrument, [])
        if t.side == TradeSide.BUY:
            lots.append((qty, price))
        else:
            remaining = qty
            while remaining > 0 and lots:
                lot_qty, lot_price = lots[0]
                close = min(remaining, lot_qty)
                cumulative_pnl += close * (price - lot_price)
                remaining -= close
                if close == lot_qty:
                    lots.pop(0)
                else:
                    lots[0] = (lot_qty - close, lot_price)
            if not lots:
                open_lots.pop(t.instrument, None)
        points.append(start_equity + cumulative_pnl)
    return points


# ---- GET /stress/regimes --------------------------------------------------


class RegimeOut(BaseModel):
    id: str
    name: str
    description: str
    flavor: str
    days: int


@router.get("/regimes", response_model=list[RegimeOut])
def list_regimes_endpoint() -> list[RegimeOut]:
    return [
        RegimeOut(
            id=p.regime_id,
            name=p.name,
            description=p.description,
            flavor=p.flavor,
            days=p.days,
        )
        for p in list_paths()
    ]


# ---- POST /stress/run -----------------------------------------------------


class RunRequest(BaseModel):
    trader_slug: str = Field(min_length=1, max_length=80)
    regime_id: str = Field(min_length=1, max_length=64)


class RunResponse(BaseModel):
    report_id: str
    cached: bool
    trader_slug: str
    chain_root: str
    regime_id: str
    days: int
    results: dict[str, Any]
    # The trader's own recorded equity curve, parallel to the simulated one.
    # Lets the UI overlay "what actually happened" against "what the policy
    # would do" — the comparison is the whole pitch.
    trader_actual_curve: list[float]
    trader_actual_total_return: float
    narrative: str
    generated_at: datetime
    # Investor Persona Lens: multi-archetype verdict on the same result.
    # MiroFish-inspired multi-agent reading of the simulation. Deterministic,
    # cached implicitly because the underlying StressResult is cached.
    personas: dict[str, Any]


@router.post("/run", response_model=RunResponse)
def run_stress(request: Request, body: RunRequest) -> RunResponse:
    """Run a behavioral stress simulation.

    Single deterministic path; no Monte Carlo. The output includes the
    trader's actual recorded equity curve for overlay.
    """
    # Stress run is the most CPU-intensive public endpoint (DNA derivation +
    # simulator pass on a cold cache). Cache hits are cheap, but the cold
    # path warrants a per-IP rate cap so a single client cannot pin the
    # engine on novel (trader, regime) pairs.
    rate_limit(request, bucket="stress:run", limit=30, window_s=60)
    path = get_path(body.regime_id)
    if path is None:
        raise HTTPException(status_code=400, detail=f"unknown regime: {body.regime_id}")

    with get_session() as session:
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

        # The trader's own recorded curve — small, useful, computed cheaply.
        trader_actual = _trader_actual_curve(trades)
        trader_actual_return = (trader_actual[-1] - trader_actual[0]) / trader_actual[0] if trader_actual else 0.0

        # Cache lookup.
        existing = session.scalar(
            select(StressReportRow).where(
                (StressReportRow.trader_id == trader.id)
                & (StressReportRow.regime_id == body.regime_id)
                & (StressReportRow.chain_root_at_run == chain_root)
            )
        )
        if existing is not None:
            # Personas were stashed inside results_json["personas"] at write
            # time. Older rows (pre-persona) won't have the key; we evaluate
            # on the fly for those, and lazily upgrade the row so future
            # reads serve from cache.
            #
            # The outer `with get_session()` context manager commits on exit,
            # so we just mutate the row's JSON and let the commit fire when
            # the response is returned. Calling session.commit() explicitly
            # here would double-commit and produce a "Transaction is already
            # closed" warning under SQLAlchemy 2.
            cached_results = dict(existing.results_json)
            if "personas" in cached_results and isinstance(cached_results["personas"], dict):
                personas = cached_results["personas"]
            else:
                personas = evaluate_panel(cached_results).to_dict()
                cached_results["personas"] = personas
                existing.results_json = cached_results
                session.flush()
            return RunResponse(
                report_id=existing.id,
                cached=True,
                trader_slug=body.trader_slug,
                chain_root=chain_root,
                regime_id=body.regime_id,
                days=int(cached_results.get("days", 0)),
                results=cached_results,
                trader_actual_curve=trader_actual,
                trader_actual_total_return=trader_actual_return,
                narrative=str(cached_results.get("narrative", "")),
                generated_at=_ensure_aware(existing.generated_at),
                personas=personas,
            )

        # No cache hit — derive DNA, run sim, persist.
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
            dna_row.chain_root_at_gen = chain_root
            dna_row.dna_json = dna.to_dict()
            dna_row.generated_at = now
            session.flush()

        result = simulate(dna, path)

        # Compute the persona panel once and stash it in the report's
        # results_json under "personas". Future cache hits serve the panel
        # directly without re-running evaluate_panel, and the response in
        # this cold path is also one consistent dict.
        result_dict = result.to_dict()
        result_dict["personas"] = evaluate_panel(result_dict).to_dict()

        report = StressReportRow(
            id=_cuid(),
            trader_id=trader.id,
            regime_id=body.regime_id,
            dna_id=dna_row.id,
            chain_root_at_run=chain_root,
            results_json=result_dict,
            path_count=1,  # always 1 in v2 — single deterministic path
            generated_at=now,
        )
        session.add(report)
        session.commit()

        return RunResponse(
            report_id=report.id,
            cached=False,
            trader_slug=body.trader_slug,
            chain_root=chain_root,
            regime_id=body.regime_id,
            days=result.days,
            results=result_dict,
            trader_actual_curve=trader_actual,
            trader_actual_total_return=trader_actual_return,
            narrative=result.narrative,
            generated_at=_ensure_aware(now),
            personas=result_dict["personas"],
        )


# ---- POST /stress/interview -----------------------------------------------
# MiroFish-inspired: ask the agent how it would react to a hypothetical.
# Deterministic answer derived from the policy + supplied market state.


class InterviewRequest(BaseModel):
    trader_slug: str = Field(min_length=1, max_length=80)
    # Hypothetical: "what if today the market dropped 5%?" The supplied
    # `today_return` is the answer (e.g. -0.05); the policy decides.
    today_return: float = Field(ge=-0.30, le=0.30)
    # Optional: simulate the policy already being in a drawdown / vol regime.
    realized_vol: float = Field(default=0.012, ge=0.0, le=0.50)
    drawdown_pct: float = Field(default=0.0, ge=0.0, le=0.80)


class InterviewResponse(BaseModel):
    trader_slug: str
    regime_state: dict[str, float]
    action_kind: str
    notional_delta: float
    reason: str
    policy_summary: dict[str, float]


@router.post("/interview", response_model=InterviewResponse)
def interview_policy(request: Request, body: InterviewRequest) -> InterviewResponse:
    """Ask the trader's behavioral policy a single hypothetical.

    Returns the deterministic decision the policy would make on a day
    where the supplied conditions hold. No LLM; the answer is reproducible
    from (trader_chain_root, today_return, realized_vol, drawdown_pct).
    """
    # Each call rebuilds the trader's chain + DNA. Tight enough to block
    # scrape-style enumeration of (trader, market-state) combinations.
    rate_limit(request, bucket="stress:interview", limit=60, window_s=60)
    with get_session() as session:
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
            raise HTTPException(status_code=409, detail="trader has no trades")

        trades = [_trade_row_to_domain(r) for r in rows]
        chain = build_chain(trades, prev_root=GENESIS_HASH)
        dna = derive_dna(trades, body.trader_slug, chain.root)
        policy = BehaviorPolicy.from_dna(dna)

        # Construct a synthetic "today" matching the supplied state. Equity
        # follows directly from drawdown_pct relative to a $100K peak.
        peak_equity = 100_000.0
        equity = peak_equity * (1 - body.drawdown_pct)
        # Assume mid-cycle for the interview: not just-opened, not stale.
        days_since_entry = int(policy.target_hold_days * 0.5)
        open_notional = equity * policy.base_notional_pct * 0.5  # half-deployed
        state = MarketState(
            day=50,  # mid-window so day-of-year heuristics behave normally
            today_return=body.today_return,
            realized_vol=body.realized_vol,
            trailing_return_10d=body.today_return * 3,  # rough proxy
            equity=equity,
            peak_equity=peak_equity,
            open_notional=open_notional,
            days_since_entry=days_since_entry,
        )
        action = decide_action(policy, state)

    return InterviewResponse(
        trader_slug=body.trader_slug,
        regime_state={
            "today_return": body.today_return,
            "realized_vol": body.realized_vol,
            "drawdown_pct": body.drawdown_pct,
        },
        action_kind=action.kind,
        notional_delta=action.notional_delta,
        reason=action.reason,
        policy_summary=policy.to_dict(),
    )


# ---- helpers ---------------------------------------------------------------

import secrets


def _cuid() -> str:
    """Tiny cuid-ish key; close enough for primary keys without importing JS."""
    return "c" + secrets.token_hex(12)
