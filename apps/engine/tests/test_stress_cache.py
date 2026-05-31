"""Tests for the stress-report cache: version invalidation + concurrent-INSERT.

Two correctness properties of `engine.routes.stress._get_or_run_report`:

  TASK 3 — version-namespaced cache. The cache key persisted in
  stress_reports.chainRootAtRun is namespaced by STRESS_ENGINE_VERSION, so a
  regime/simulator recalibration (which bumps the version) MISSES every old row
  and regenerates, instead of serving a stale report forever. Migration-free:
  no new column — the version is folded into a value already stored + looked up.

  TASK 4 — concurrent cold INSERT race. Two simultaneous cold requests for the
  same (trader, regime, version, chain_root) both fall through and INSERT; the
  unique constraint lets one win, and the loser must catch IntegrityError and
  re-read the winner's row (cache hit) rather than 500.

These run against a real SQLAlchemy ORM on in-memory SQLite (JSONB compiled to
JSON, the real UniqueConstraint enforced, real SAVEPOINTs) so the actual helper
code path is exercised without a Postgres dependency — matching the rest of the
DB-free engine suite.
"""

from __future__ import annotations

from collections.abc import Iterator
from datetime import UTC, datetime

import pytest
from sqlalchemy import create_engine, select
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.ext.compiler import compiles
from sqlalchemy.orm import Session

from engine.db import StrategyDNARow, StressReportRow
from engine.routes import stress as stress_route
from engine.routes.stress import (
    DNA_SCHEMA_VERSION,
    STRESS_ENGINE_VERSION,
    _get_or_run_report,
    _versioned_chain_root,
)
from engine.stress import derive_dna, get_path


# Teach SQLite to materialize the Postgres JSONB columns as JSON so the real
# StressReportRow table can be created and round-tripped in-memory.
@compiles(JSONB, "sqlite")
def _compile_jsonb_sqlite(element, compiler, **kw):  # noqa: ANN001, ANN201
    return compiler.visit_JSON(element, **kw)


_TRADER_ID = "trader_cache_test"
_CHAIN_ROOT = "a" * 64


@pytest.fixture
def sqlite_session() -> Iterator[Session]:
    """A session over an in-memory SQLite DB with just the stress_reports table.

    FK targets (trader/regime/dna) aren't created; SQLite doesn't enforce FKs
    unless PRAGMA foreign_keys=ON, which we leave off — the helper only needs
    the stress_reports table and its unique constraint.
    """
    engine = create_engine("sqlite://", future=True)
    # `__table__` is a Table at runtime; the SQLAlchemy stubs type it as the
    # broader FromClause, which has no `.create`. Suppress the false positive.
    StressReportRow.__table__.create(engine)  # type: ignore[attr-defined]
    with Session(engine, future=True) as session:
        yield session


def _dna_and_path():
    """A real DNA + regime path so the helper runs the real simulator."""
    from datetime import datetime as _dt
    from decimal import Decimal

    from engine.verification import Trade, TradeSide

    trades = [
        Trade(
            instrument="AAPL",
            side=TradeSide.BUY,
            qty=Decimal("10"),
            price=Decimal("210.00"),
            executed_at=_dt(2026, 1, 1, 14, 30, tzinfo=UTC),
            alpaca_exec_id="e1",
            alpaca_account="U1",
        ),
        Trade(
            instrument="AAPL",
            side=TradeSide.SELL,
            qty=Decimal("10"),
            price=Decimal("215.00"),
            executed_at=_dt(2026, 1, 8, 15, 0, tzinfo=UTC),
            alpaca_exec_id="e2",
            alpaca_account="U1",
        ),
    ]
    dna = derive_dna(trades, "demo-trader", _CHAIN_ROOT)
    path = get_path("gfc-2008")
    assert path is not None
    return dna, path


def _dna_row() -> StrategyDNARow:
    # Only `.id` is read by the helper; build a bare row.
    return StrategyDNARow(
        id="dna_1",
        trader_id=_TRADER_ID,
        chain_root_at_gen=_CHAIN_ROOT,
        dna_json={},
        generated_at=datetime.now(UTC),
    )


# --- TASK 3: version namespacing -------------------------------------------


def test_versioned_root_contains_dna_schema_version() -> None:
    """The engine version must roll the DNA schema version in, so a DNA schema
    bump also invalidates the cache."""
    assert DNA_SCHEMA_VERSION in STRESS_ENGINE_VERSION
    key = _versioned_chain_root(_CHAIN_ROOT)
    assert STRESS_ENGINE_VERSION in key
    assert key.endswith(_CHAIN_ROOT)
    # Must not be a bare root — old (unversioned) rows must not collide.
    assert key != _CHAIN_ROOT


def test_versioned_root_changes_when_version_changes(monkeypatch) -> None:
    """Bumping the version must change the persisted/looked-up key, which is
    what forces a cache miss against rows written under the old version."""
    before = _versioned_chain_root(_CHAIN_ROOT)
    monkeypatch.setattr(stress_route, "STRESS_ENGINE_VERSION", "tim-dna/v9|paths:99|sim:99")
    after = _versioned_chain_root(_CHAIN_ROOT)
    assert before != after
    assert after.endswith(_CHAIN_ROOT)


def test_persisted_cache_key_is_versioned(sqlite_session: Session) -> None:
    """A cold run must store the VERSIONED root in chainRootAtRun (never the
    bare chain root), so the cache is namespaced by engine version on disk."""
    dna, path = _dna_and_path()
    report, _result, cached = _get_or_run_report(
        sqlite_session, _TRADER_ID, _dna_row(), dna, path, _CHAIN_ROOT
    )
    assert cached is False
    assert report.chain_root_at_run == _versioned_chain_root(_CHAIN_ROOT)
    assert report.chain_root_at_run != _CHAIN_ROOT


def test_warm_read_hits_cache(sqlite_session: Session) -> None:
    """Second call with the same inputs is a cache hit, not a second INSERT."""
    dna, path = _dna_and_path()
    r1, _d1, c1 = _get_or_run_report(
        sqlite_session, _TRADER_ID, _dna_row(), dna, path, _CHAIN_ROOT
    )
    r2, _d2, c2 = _get_or_run_report(
        sqlite_session, _TRADER_ID, _dna_row(), dna, path, _CHAIN_ROOT
    )
    assert c1 is False and c2 is True
    assert r1.id == r2.id
    rows = sqlite_session.scalars(select(StressReportRow)).all()
    assert len(rows) == 1, "warm read must not write a second row"


def test_old_unversioned_row_is_a_miss(sqlite_session: Session) -> None:
    """A legacy row stored under the BARE chain root (pre-versioning) must not
    satisfy a versioned lookup — proving the bump invalidates stale reports.
    We simulate one such legacy row, then run: the helper must MISS it and
    INSERT a fresh, versioned row."""
    dna, path = _dna_and_path()
    legacy = StressReportRow(
        id="legacy_1",
        trader_id=_TRADER_ID,
        regime_id=path.regime_id,
        dna_id="dna_1",
        chain_root_at_run=_CHAIN_ROOT,  # bare, unversioned — the old scheme
        results_json={"total_return": -0.99, "stale": True},
        path_count=1,
        generated_at=datetime.now(UTC),
    )
    sqlite_session.add(legacy)
    sqlite_session.flush()

    report, result, cached = _get_or_run_report(
        sqlite_session, _TRADER_ID, _dna_row(), dna, path, _CHAIN_ROOT
    )
    assert cached is False, "must regenerate, not serve the stale unversioned row"
    assert report.id != "legacy_1"
    assert result.get("stale") is not True
    rows = sqlite_session.scalars(select(StressReportRow)).all()
    assert len(rows) == 2  # the legacy row survives; a fresh versioned row added


def test_version_bump_forces_fresh_report(sqlite_session: Session, monkeypatch) -> None:
    """End-to-end version-invalidation: run once, bump the version, run again.
    The post-bump call must MISS the pre-bump row and generate a new one."""
    dna, path = _dna_and_path()
    r1, _d1, c1 = _get_or_run_report(
        sqlite_session, _TRADER_ID, _dna_row(), dna, path, _CHAIN_ROOT
    )
    assert c1 is False

    monkeypatch.setattr(stress_route, "STRESS_ENGINE_VERSION", "tim-dna/v1|paths:99|sim:99")
    r2, _d2, c2 = _get_or_run_report(
        sqlite_session, _TRADER_ID, _dna_row(), dna, path, _CHAIN_ROOT
    )
    assert c2 is False, "a version bump must miss the old row and regenerate"
    assert r1.id != r2.id
    assert r1.chain_root_at_run != r2.chain_root_at_run
    rows = sqlite_session.scalars(select(StressReportRow)).all()
    assert len(rows) == 2


# --- TASK 4: concurrent-INSERT race ----------------------------------------


def test_concurrent_insert_race_does_not_raise(sqlite_session: Session) -> None:
    """Simulate the race: a competing writer commits the report row first, then
    our cold path tries to INSERT the same unique key. The helper must catch the
    IntegrityError, re-read the winner's row, and return it as a cache hit —
    never propagate a 500-class error."""
    dna, path = _dna_and_path()
    cache_root = _versioned_chain_root(_CHAIN_ROOT)

    # The "other request" wins the race: its row is already present.
    winner = StressReportRow(
        id="winner_1",
        trader_id=_TRADER_ID,
        regime_id=path.regime_id,
        dna_id="dna_1",
        chain_root_at_run=cache_root,
        results_json={"total_return": -0.081, "personas": {"diversity": 0}},
        path_count=1,
        generated_at=datetime.now(UTC),
    )
    sqlite_session.add(winner)
    sqlite_session.flush()

    # Force a cold-path collision: blind the first SELECT so the helper believes
    # the cache is cold and proceeds to INSERT (which then violates the unique
    # key, exactly as a real concurrent cold request would).
    real_scalar = sqlite_session.scalar
    state = {"first": True}

    def _blind_first_scalar(stmt, *a, **k):  # noqa: ANN001, ANN202
        if state["first"]:
            state["first"] = False
            return None  # pretend the row isn't there yet (cold cache view)
        return real_scalar(stmt, *a, **k)

    sqlite_session.scalar = _blind_first_scalar  # type: ignore[method-assign]
    try:
        report, result, cached = _get_or_run_report(
            sqlite_session, _TRADER_ID, _dna_row(), dna, path, _CHAIN_ROOT
        )
    finally:
        sqlite_session.scalar = real_scalar  # type: ignore[method-assign]

    assert cached is True, "loser of the race must serve the winner's row as a hit"
    assert report.id == "winner_1"
    # Exactly one row for this key — the race did not duplicate it.
    rows = sqlite_session.scalars(
        select(StressReportRow).where(StressReportRow.chain_root_at_run == cache_root)
    ).all()
    assert len(rows) == 1
