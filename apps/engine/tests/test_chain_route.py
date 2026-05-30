"""Tests for the /chain/build HTTP endpoint.

The route is thin but it owns one load-bearing invariant: the chain order
is `(executed_at, alpaca_exec_id, original_index)`. If the caller submits the
same set of fills in a different order, the resulting root MUST be identical.
Without that, a trader's published root would be at the mercy of whatever
order the API client iterated rows in.
"""

from __future__ import annotations

from fastapi.testclient import TestClient

from engine.config import get_settings
from engine.main import app

client = TestClient(app)


def _auth_header() -> dict[str, str]:
    return {"Authorization": f"Bearer {get_settings().engine_shared_secret}"}


def _trade(
    instrument: str,
    side: str,
    qty: str,
    price: str,
    executed_at: str,
    alpaca_exec_id: str | None = None,
) -> dict:
    body: dict = {
        "instrument": instrument,
        "side": side,
        "qty": qty,
        "price": price,
        "executed_at": executed_at,
    }
    if alpaca_exec_id is not None:
        body["alpaca_exec_id"] = alpaca_exec_id
    return body


def test_build_chain_requires_secret() -> None:
    resp = client.post("/chain/build", json={"trades": []})
    assert resp.status_code == 401


def test_build_chain_rejects_empty_trades() -> None:
    resp = client.post("/chain/build", json={"trades": []}, headers=_auth_header())
    assert resp.status_code == 400


def test_chain_root_stable_across_input_order_with_same_timestamp() -> None:
    """Two trades at the same instant submitted in either input order must
    produce the same chain root. The tiebreaker is `alpaca_exec_id`.
    """
    a = _trade("AAPL", "buy", "10", "210.00", "2026-01-01T14:30:00Z", "exec_a")
    b = _trade("AAPL", "sell", "10", "215.00", "2026-01-01T14:30:00Z", "exec_b")

    r1 = client.post("/chain/build", json={"trades": [a, b]}, headers=_auth_header())
    r2 = client.post("/chain/build", json={"trades": [b, a]}, headers=_auth_header())
    assert r1.status_code == 200
    assert r2.status_code == 200
    assert r1.json()["root_hash"] == r2.json()["root_hash"], (
        "Chain root must not depend on caller input order when "
        "(executed_at, alpaca_exec_id) is stable."
    )


def test_chain_root_changes_when_exec_id_changes() -> None:
    """Sanity check: a different exec_id at the same instant is a different
    trade and must produce a different root."""
    a = _trade("AAPL", "buy", "10", "210.00", "2026-01-01T14:30:00Z", "exec_a")
    b_same_data = _trade("AAPL", "buy", "10", "210.00", "2026-01-01T14:30:00Z", "exec_b")

    r1 = client.post("/chain/build", json={"trades": [a]}, headers=_auth_header())
    r2 = client.post("/chain/build", json={"trades": [b_same_data]}, headers=_auth_header())
    assert r1.json()["root_hash"] != r2.json()["root_hash"]


def test_chain_root_stable_when_no_exec_ids() -> None:
    """CSV uploads carry no exec_id. With both fields equal, the tertiary
    `original_index` tiebreaker pins the order to caller-supplied. That's
    fine — CSV input is by definition the user's chosen order."""
    a = _trade("AAPL", "buy", "10", "210.00", "2026-01-01T14:30:00Z")
    b = _trade("AAPL", "sell", "10", "215.00", "2026-01-01T14:30:00Z")

    r1 = client.post("/chain/build", json={"trades": [a, b]}, headers=_auth_header())
    r2 = client.post("/chain/build", json={"trades": [a, b]}, headers=_auth_header())
    assert r1.json()["root_hash"] == r2.json()["root_hash"]
