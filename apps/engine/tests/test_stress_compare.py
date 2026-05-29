"""Tests for the /stress/compare surface.

Two layers, matching the rest of the engine test suite:

  - A request-validation test that runs without a database (the regime-list
    cap is enforced by Pydantic before the route body — and before any DB
    session — so it stays honest even though CI has no Postgres).
  - A pure-function test of `_compare_entry`, the projection that turns a full
    StressResult into the compact per-regime row the comparison view renders.
    Driven through the real simulator so it can't drift from the result shape.
"""

from __future__ import annotations

from fastapi.testclient import TestClient

from engine.main import app
from engine.routes.stress import _compare_entry
from engine.stress import derive_dna, evaluate_panel, get_path, list_paths, simulate

client = TestClient(app)


def test_compare_rejects_oversized_regime_list() -> None:
    """regime_ids is capped at 32 so a caller can't request an unbounded fan
    of simulations. The cap is a Pydantic max_length → 422 before the handler
    (and the DB) is ever reached."""
    body = {
        "trader_slug": "demo-trader",
        "regime_ids": [f"regime-{i}" for i in range(33)],
    }
    resp = client.post("/stress/compare", json=body)
    assert resp.status_code == 422


def test_compare_entry_projects_expected_shape(sample_trades) -> None:
    """_compare_entry must surface the scalars + equity curve + persona spread
    the comparison UI consumes, with the right types, for any real result."""
    dna = derive_dna(sample_trades, "demo-trader", "0" * 64)
    path = get_path(list_paths()[0].regime_id)
    assert path is not None

    result_dict = simulate(dna, path).to_dict()
    result_dict["personas"] = evaluate_panel(result_dict).to_dict()

    entry = _compare_entry(result_dict, cached=True)

    assert entry["regime_id"] == path.regime_id
    assert entry["cached"] is True
    assert isinstance(entry["total_return"], float)
    assert isinstance(entry["max_drawdown"], float)
    assert isinstance(entry["panel_diversity"], int)
    assert isinstance(entry["panel_consensus"], str)
    # equity_curve includes day 0, so it is one longer than the day count.
    assert len(entry["equity_curve"]) == entry["days"] + 1
    # recovery_days is nullable (None when the policy never recovered).
    assert entry["recovery_days"] is None or isinstance(entry["recovery_days"], int)
    # Every field the response model requires must be present.
    required = {
        "regime_id", "name", "description", "flavor", "days", "total_return",
        "max_drawdown", "days_in_drawdown", "recovery_days", "sit_out_days",
        "entry_count", "exit_count", "equity_curve", "panel_diversity",
        "panel_consensus", "cached",
    }
    assert required <= entry.keys()
