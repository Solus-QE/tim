"""Stress Lab v2 HTTP surface.

  GET  /stress/regimes              — list available regime paths
  POST /stress/run                  — run a behavioral simulation, cached
                                       by (trader, regime, chain_root)
  POST /stress/compare              — run several regimes in one pass
  POST /stress/custom               — run a user-defined synthetic regime;
                                       ephemeral (built from params, not stored)
  POST /stress/resilience           — adversarial resilience: how much edge
                                       survives a playbook-aware competitor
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
from sqlalchemy.exc import IntegrityError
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
from engine.routes._validate import validate_trader_slug
from engine.stress import (
    BehaviorPolicy,
    MarketPath,
    MarketState,
    StrategyDNA,
    assess_resilience,
    build_custom_path,
    canonical_custom_spec,
    decide_action,
    derive_dna,
    evaluate_panel,
    get_path,
    list_paths,
    simulate,
)
from engine.stress.dna import SCHEMA_VERSION as DNA_SCHEMA_VERSION
from engine.stress.simulator import SIM_START_EQUITY
from engine.verification import GENESIS_HASH, Trade, TradeSide, build_chain

router = APIRouter(prefix="/stress", tags=["stress"])

# --- stress-engine version (cache invalidation) ----------------------------
#
# The stress cache is content-keyed by (trader, regime, chainRootAtRun) — the
# `@@unique([traderId, regimeId, chainRootAtRun])` constraint on stress_reports.
# That key captures the *inputs* (which trader, which regime, which chain) but
# NOT the *code* that turned them into a report. So if we recalibrate a regime
# path or change the simulator, every already-cached row would keep serving the
# stale result forever — a silent correctness bug.
#
# There is no version column on stress_reports and we are not allowed to add one
# (no schema migrations from here). The migration-free fix: fold a version token
# into the value we already store and look up on — chainRootAtRun. We never read
# chainRootAtRun back as a literal chain root (it's only ever compared for cache
# identity and surfaced as an opaque "generated from this chain" marker), so
# namespacing it with a version prefix is safe and changes no other behavior.
# A bump makes the composite key miss every old row, forcing a fresh report; old
# rows stay queryable by report_id. Bump REGIME_PATHS_VERSION when a path's
# realized output changes, SIMULATOR_VERSION when the simulator math changes; the
# DNA schema version rides along automatically.
REGIME_PATHS_VERSION = "2"  # bumped: covid-2020 + bull-1995-99 recalibrated
SIMULATOR_VERSION = "1"
STRESS_ENGINE_VERSION = f"{DNA_SCHEMA_VERSION}|paths:{REGIME_PATHS_VERSION}|sim:{SIMULATOR_VERSION}"


def _versioned_chain_root(chain_root: str) -> str:
    """Namespace a chain root with the stress-engine version for cache keying.

    The result is what we persist in (and look up against) stress_reports.
    chainRootAtRun, so a version bump forces a cache miss without a schema
    change. Deterministic and collision-free: the engine version contains no
    hex chars so it can't be confused with a bare root.
    """
    return f"v={STRESS_ENGINE_VERSION}:{chain_root}"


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
        alpaca_exec_id=row.alpaca_exec_id,
        alpaca_account=row.alpaca_account,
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


# ---- shared report derivation (used by /stress/run and /stress/compare) ---


def _resolve_dna_row(
    session: Session, trader_id: str, chain_root: str, dna: StrategyDNA
) -> StrategyDNARow:
    """Fetch (or create / refresh) the trader's StrategyDNA row.

    The DNA is regenerated only when the chain root advances past what the
    stored row was derived from; otherwise the existing row is returned
    untouched. Shared by /stress/run and /stress/compare so a cold report
    always points at a DNA row consistent with the chain it was run against.
    """
    dna_row = session.scalar(
        select(StrategyDNARow).where(StrategyDNARow.trader_id == trader_id)
    )
    if dna_row is None:
        dna_row = StrategyDNARow(
            id=_cuid(),
            trader_id=trader_id,
            chain_root_at_gen=chain_root,
            dna_json=dna.to_dict(),
            generated_at=datetime.now(UTC),
        )
        session.add(dna_row)
        session.flush()
    elif dna_row.chain_root_at_gen != chain_root:
        dna_row.chain_root_at_gen = chain_root
        dna_row.dna_json = dna.to_dict()
        dna_row.generated_at = datetime.now(UTC)
        session.flush()
    return dna_row


def _get_or_run_report(
    session: Session,
    trader_id: str,
    dna_row: StrategyDNARow,
    dna: StrategyDNA,
    path: MarketPath,
    chain_root: str,
) -> tuple[StressReportRow, dict[str, Any], bool]:
    """Return the cached StressReport for (trader, regime, chain_root), or run
    the simulation once and persist it.

    Returns (report_row, results_dict_with_personas, cached). Never commits —
    the caller's `get_session()` context manager owns the transaction, so a
    cold run inside a multi-regime /stress/compare loop persists atomically
    with every other regime in the same request. (This is also why /stress/run
    no longer calls session.commit() itself: a single owner of the commit
    avoids the double-commit the old cold path risked.)

    The cache key persisted in chain_root_at_run is *version-namespaced*
    (`_versioned_chain_root`) so a regime/simulator recalibration can't serve a
    stale report — the bump simply misses every old row. Cold INSERTs are
    guarded against a concurrent-writer race: two simultaneous cold requests for
    the same (trader, regime, version, chain_root) both fall through here, but
    the `@@unique([traderId, regimeId, chainRootAtRun])` constraint lets only
    one INSERT win; the loser catches IntegrityError and re-reads the row the
    winner just wrote, instead of bubbling a 500.
    """
    cache_root = _versioned_chain_root(chain_root)

    def _read() -> StressReportRow | None:
        return session.scalar(
            select(StressReportRow).where(
                (StressReportRow.trader_id == trader_id)
                & (StressReportRow.regime_id == path.regime_id)
                & (StressReportRow.chain_root_at_run == cache_root)
            )
        )

    existing = _read()
    if existing is not None:
        # Older rows predate the persona panel; evaluate on the fly and lazily
        # upgrade the row so future reads serve it straight from cache.
        cached_results = dict(existing.results_json)
        if not isinstance(cached_results.get("personas"), dict):
            cached_results["personas"] = evaluate_panel(cached_results).to_dict()
            existing.results_json = cached_results
            session.flush()
        return existing, cached_results, True

    result_dict = simulate(dna, path).to_dict()
    result_dict["personas"] = evaluate_panel(result_dict).to_dict()
    report = StressReportRow(
        id=_cuid(),
        trader_id=trader_id,
        regime_id=path.regime_id,
        dna_id=dna_row.id,
        chain_root_at_run=cache_root,
        results_json=result_dict,
        path_count=1,  # always 1 in v2 — single deterministic path
        generated_at=datetime.now(UTC),
    )
    try:
        # SAVEPOINT around the INSERT so a unique-constraint collision rolls back
        # only this row, not the whole (possibly multi-regime) transaction. The
        # `add` and `flush` must happen *inside* the savepoint: begin_nested()
        # takes its snapshot by flushing already-pending objects, so adding the
        # report before entering would emit the INSERT outside the savepoint and
        # a collision would poison the outer transaction instead.
        with session.begin_nested():
            session.add(report)
            session.flush()
    except IntegrityError:
        # A concurrent cold request beat us to the unique key. The savepoint is
        # rolled back (outer transaction still live), so re-read the row the
        # winner wrote and serve it as a cache hit. The simulation is
        # deterministic, so the winner's result equals what we just computed —
        # we simply don't duplicate the row.
        winner = _read()
        if winner is None:  # pragma: no cover - constraint violated for another reason
            raise
        cached_results = dict(winner.results_json)
        if not isinstance(cached_results.get("personas"), dict):
            cached_results["personas"] = evaluate_panel(cached_results).to_dict()
            winner.results_json = cached_results
            session.flush()
        return winner, cached_results, True
    return report, result_dict, False


def _compare_entry(result_dict: dict[str, Any], *, cached: bool) -> dict[str, Any]:
    """Project a full StressResult dict into the compact per-regime entry the
    comparison view needs: scalar metrics + the equity curve for the overlay
    chart + the persona-panel spread. Pure — unit-tested without a DB.
    """
    path_summary = result_dict.get("path_summary", {}) or {}
    personas = result_dict.get("personas", {}) or {}
    return {
        "regime_id": str(result_dict.get("regime_id", path_summary.get("regime_id", ""))),
        "name": str(path_summary.get("name", "")),
        "description": str(path_summary.get("description", "")),
        "flavor": str(path_summary.get("flavor", "synthetic")),
        "days": int(result_dict.get("days", 0)),
        "total_return": float(result_dict.get("total_return", 0.0)),
        "max_drawdown": float(result_dict.get("max_drawdown", 0.0)),
        "days_in_drawdown": int(result_dict.get("days_in_drawdown", 0)),
        "recovery_days": result_dict.get("recovery_days"),
        "sit_out_days": int(result_dict.get("sit_out_days", 0)),
        "entry_count": int(result_dict.get("entry_count", 0)),
        "exit_count": int(result_dict.get("exit_count", 0)),
        "equity_curve": [float(v) for v in result_dict.get("equity_curve", [])],
        "panel_diversity": int(personas.get("diversity", 0)),
        "panel_consensus": str(personas.get("consensus", "")),
        "cached": cached,
    }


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
    # Enforce the `^[a-z0-9-]+$` slug shape the web BFF guarantees before any DB
    # work (the public stress port is reachable directly if exposed). The query
    # is parameterised, so this is defense-in-depth + an early uniform 400.
    validate_trader_slug(body.trader_slug)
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

        # Resolve DNA (regenerated only when the chain advanced) and the
        # report (run + persist on a cold cache, read back otherwise). Both
        # helpers are shared with /stress/compare so the two endpoints can
        # never drift on how a report is derived, cached, or persisted.
        dna = derive_dna(trades, body.trader_slug, chain_root)
        dna_row = _resolve_dna_row(session, trader.id, chain_root, dna)
        report, result_dict, cached = _get_or_run_report(
            session, trader.id, dna_row, dna, path, chain_root
        )

        return RunResponse(
            report_id=report.id,
            cached=cached,
            trader_slug=body.trader_slug,
            chain_root=chain_root,
            regime_id=body.regime_id,
            days=int(result_dict.get("days", 0)),
            results=result_dict,
            trader_actual_curve=trader_actual,
            trader_actual_total_return=trader_actual_return,
            narrative=str(result_dict.get("narrative", "")),
            generated_at=_ensure_aware(report.generated_at),
            personas=result_dict["personas"],
        )


# ---- POST /stress/custom --------------------------------------------------
# Run the trader's behavioral policy against a regime the *user* defines
# (annualized drift + vol + optional one-day shocks). Unlike /run and /compare
# this is ephemeral: the MarketPath is built from the supplied parameters,
# simulated on the fly, and returned — nothing is written to regimes /
# stress_reports. The simulation is deterministic, so identical parameters
# always reproduce the same result; we accept the (rate-limited, sub-second)
# recompute cost in exchange for not letting a public endpoint accrete
# arbitrary rows in the shared tables. Parameters are clamped server-side in
# `canonical_custom_spec`, so an out-of-range slider is corrected, not rejected.


class ShockInput(BaseModel):
    # A single-day additive return shock at `day` (0-indexed within the path).
    day: int = Field(ge=0, le=1000)
    magnitude: float = Field(ge=-0.95, le=0.95)


class CustomRunRequest(BaseModel):
    trader_slug: str = Field(min_length=1, max_length=80)
    # Annualized drift / vol. Permissive Pydantic bounds; the real (tighter)
    # clamp into the calibrated range happens in canonical_custom_spec.
    mu: float = Field(ge=-3.0, le=3.0)
    sigma: float = Field(gt=0.0, le=3.0)
    days: int = Field(default=252, ge=1, le=1000)
    shocks: list[ShockInput] = Field(default_factory=list, max_length=64)
    name: str | None = Field(default=None, max_length=80)
    description: str | None = Field(default=None, max_length=240)


class CustomRunResponse(BaseModel):
    trader_slug: str
    chain_root: str
    regime_id: str
    name: str
    description: str
    days: int
    results: dict[str, Any]
    trader_actual_curve: list[float]
    trader_actual_total_return: float
    narrative: str
    personas: dict[str, Any]
    generated_at: datetime


@router.post("/custom", response_model=CustomRunResponse)
def run_custom_stress(request: Request, body: CustomRunRequest) -> CustomRunResponse:
    """Run a behavioral simulation against a user-defined synthetic regime.

    Ephemeral and deterministic: same parameters → same result, nothing stored.
    """
    # Always a cold sim (never cached), so the tightest of the stress caps.
    rate_limit(request, bucket="stress:custom", limit=12, window_s=60)
    validate_trader_slug(body.trader_slug)

    # Clamp + canonicalize, then build the deterministic path. Done before any
    # DB work so a bad parameter set is cheap to reject.
    spec = canonical_custom_spec(
        mu=body.mu,
        sigma=body.sigma,
        days=body.days,
        shocks=[(s.day, s.magnitude) for s in body.shocks],
        name=body.name,
        description=body.description,
    )
    path = build_custom_path(spec)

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
            raise HTTPException(
                status_code=409, detail="trader has no trades; nothing to stress"
            )

        trades = [_trade_row_to_domain(r) for r in rows]
        chain = build_chain(trades, prev_root=GENESIS_HASH)
        chain_root = chain.root
        trader_actual = _trader_actual_curve(trades)
        trader_actual_return = (
            (trader_actual[-1] - trader_actual[0]) / trader_actual[0] if trader_actual else 0.0
        )
        dna = derive_dna(trades, body.trader_slug, chain_root)

    # Pure compute, outside the session — custom regimes persist nothing.
    result_dict = simulate(dna, path).to_dict()
    result_dict["personas"] = evaluate_panel(result_dict).to_dict()

    return CustomRunResponse(
        trader_slug=body.trader_slug,
        chain_root=chain_root,
        regime_id=spec.regime_id,
        name=spec.name,
        description=spec.description,
        days=int(result_dict.get("days", 0)),
        results=result_dict,
        trader_actual_curve=trader_actual,
        trader_actual_total_return=trader_actual_return,
        narrative=str(result_dict.get("narrative", "")),
        personas=result_dict["personas"],
        generated_at=datetime.now(UTC),
    )


# ---- POST /stress/resilience ----------------------------------------------
# Adversarial resilience: re-run the policy against a competitor that fades its
# fills (worst on forced stop exits) and report how much of the edge survives. A
# disclosure framed as a resilience score, never a vulnerability list. Ephemeral
# and deterministic — two cheap sims, nothing persisted.


class ResilienceRequest(BaseModel):
    trader_slug: str = Field(min_length=1, max_length=80)
    regime_id: str = Field(min_length=1, max_length=64)


class ResilienceResponse(BaseModel):
    trader_slug: str
    chain_root: str
    regime_id: str
    regime_name: str
    # Share (0-100) of the strategy's edge that survives the adversary; null
    # when the policy makes no meaningful profit in this regime to begin with.
    resilience_score: int | None
    baseline_return: float
    adversarial_return: float
    cost_drag: float
    fill_count: int
    stop_exit_count: int
    baseline_curve: list[float]
    adversarial_curve: list[float]
    narrative: str
    generated_at: datetime


@router.post("/resilience", response_model=ResilienceResponse)
def run_resilience(request: Request, body: ResilienceRequest) -> ResilienceResponse:
    """Assess how much of the policy's edge survives a playbook-aware adversary.

    Curated regimes only (the attack is pinned to a specific path). Runs a
    baseline and an adversarial simulation and returns the comparison.
    Deterministic; nothing is stored.
    """
    # Two sims per call (baseline + adversarial), so a per-IP cap that sits
    # between /run (cached, lighter) and /compare (many regimes).
    rate_limit(request, bucket="stress:resilience", limit=20, window_s=60)
    validate_trader_slug(body.trader_slug)
    path = get_path(body.regime_id)
    if path is None:
        raise HTTPException(status_code=400, detail=f"unknown regime: {body.regime_id}")

    with get_session() as session:
        trader = session.scalar(
            select(TraderProfileRow).where(TraderProfileRow.public_slug == body.trader_slug)
        )
        if trader is None:
            raise HTTPException(status_code=404, detail="trader not found")
        if trader.adversarial_opt_out:
            # The trader has declined adversarial resilience testing entirely.
            # Defense-in-depth: the web already hides the surface, but the engine
            # is publicly reachable, so it must refuse here too.
            raise HTTPException(
                status_code=403,
                detail="this trader has opted out of adversarial resilience testing",
            )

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
                status_code=409, detail="trader has no trades; nothing to stress"
            )

        trades = [_trade_row_to_domain(r) for r in rows]
        chain = build_chain(trades, prev_root=GENESIS_HASH)
        chain_root = chain.root
        dna = derive_dna(trades, body.trader_slug, chain_root)

    # Pure compute outside the session — resilience persists nothing.
    result = assess_resilience(dna, path)

    return ResilienceResponse(
        trader_slug=body.trader_slug,
        chain_root=chain_root,
        regime_id=path.regime_id,
        regime_name=result.regime_name,
        resilience_score=result.resilience_score,
        baseline_return=result.baseline_return,
        adversarial_return=result.adversarial_return,
        cost_drag=result.cost_drag,
        fill_count=result.fill_count,
        stop_exit_count=result.stop_exit_count,
        baseline_curve=result.baseline_curve,
        adversarial_curve=result.adversarial_curve,
        narrative=result.narrative,
        generated_at=datetime.now(UTC),
    )


# ---- POST /stress/compare -------------------------------------------------
# Run the trader's policy across several regimes in one pass and return a
# compact per-regime comparison. The DNA is derived once and each regime is a
# cache hit after its first run. This powers the side-by-side
# "vs 2008 / vs 2020 / vs 1987" comparison surface.


class CompareRequest(BaseModel):
    trader_slug: str = Field(min_length=1, max_length=80)
    # Optional subset; default (null/empty) compares every curated regime.
    # Capped so a caller can't request an unbounded fan of simulations.
    regime_ids: list[str] | None = Field(default=None, max_length=32)


class CompareRegimeOut(BaseModel):
    regime_id: str
    name: str
    description: str
    flavor: str
    days: int
    total_return: float
    max_drawdown: float
    days_in_drawdown: int
    recovery_days: int | None
    sit_out_days: int
    entry_count: int
    exit_count: int
    # Equity curve (length days+1) so the UI can overlay every regime on one
    # axis. Drawdown / notional are omitted — the deep single-regime view
    # carries those; the comparison only needs the headline shape + scalars.
    equity_curve: list[float]
    panel_diversity: int
    panel_consensus: str
    cached: bool


class CompareResponse(BaseModel):
    trader_slug: str
    chain_root: str
    sim_start_equity: float
    trader_actual_curve: list[float]
    trader_actual_total_return: float
    regimes: list[CompareRegimeOut]
    generated_at: datetime


@router.post("/compare", response_model=CompareResponse)
def compare_regimes(request: Request, body: CompareRequest) -> CompareResponse:
    """Compare the trader's behavioral policy across multiple regimes at once.

    Cheaper than N separate /stress/run calls: the chain is built and the DNA
    derived a single time, then each regime is a cache hit or a one-off sim
    persisted in the same transaction. Deterministic and cached, so repeat
    views are free.
    """
    # Heavier than /stress/run (up to N sims on a cold trader), so a tighter
    # per-IP cap. Warm caches make the common case a handful of reads.
    rate_limit(request, bucket="stress:compare", limit=15, window_s=60)
    validate_trader_slug(body.trader_slug)

    # Resolve the requested regimes: an explicit subset (deduped, known-only)
    # or the full curated library. Unknown ids are dropped rather than erroring
    # — a stale id in a bookmarked URL shouldn't 400 the whole comparison.
    if body.regime_ids:
        seen: set[str] = set()
        requested: list[str] = []
        for rid in body.regime_ids:
            if rid and rid not in seen and get_path(rid) is not None:
                seen.add(rid)
                requested.append(rid)
    else:
        requested = [p.regime_id for p in list_paths()]
    if not requested:
        raise HTTPException(status_code=400, detail="no known regimes to compare")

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
                status_code=409, detail="trader has no trades; nothing to stress"
            )

        trades = [_trade_row_to_domain(r) for r in rows]
        chain = build_chain(trades, prev_root=GENESIS_HASH)
        chain_root = chain.root

        trader_actual = _trader_actual_curve(trades)
        trader_actual_return = (
            (trader_actual[-1] - trader_actual[0]) / trader_actual[0] if trader_actual else 0.0
        )

        # Derive DNA + resolve the row once; every regime reuses it.
        dna = derive_dna(trades, body.trader_slug, chain_root)
        dna_row = _resolve_dna_row(session, trader.id, chain_root, dna)

        entries: list[CompareRegimeOut] = []
        for rid in requested:
            path = get_path(rid)
            if path is None:  # already filtered above; keep reality honest
                continue
            _report, result_dict, cached = _get_or_run_report(
                session, trader.id, dna_row, dna, path, chain_root
            )
            entries.append(CompareRegimeOut(**_compare_entry(result_dict, cached=cached)))

        return CompareResponse(
            trader_slug=body.trader_slug,
            chain_root=chain_root,
            sim_start_equity=SIM_START_EQUITY,
            trader_actual_curve=trader_actual,
            trader_actual_total_return=trader_actual_return,
            regimes=entries,
            generated_at=datetime.now(UTC),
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
    validate_trader_slug(body.trader_slug)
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
