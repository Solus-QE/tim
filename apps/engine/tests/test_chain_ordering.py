"""Cross-language canonical-ordering golden test for the chain builder.

The engine's `/chain/build` route sorts incoming trades by the canonical key
`(executed_at asc, (alpaca_exec_id or "") asc, original_index asc)` before
hashing (engine/routes/chain.py). The web onboarding route re-sorts with the
identical key in TypeScript, so the two must agree byte-for-byte — a trader's
published root must not depend on which order rows happened to be submitted in,
*or* on which service built the chain.

This pins that ordering with a fixture engineered to exercise every tier of the
sort key at once:

  - distinct timestamps (primary key),
  - empty/None exec_id vs non-empty (secondary key; empty sorts FIRST),
  - a true tie on (timestamp, exec_id) that must fall back to original input
    index (tertiary key).

Each trade carries a distinct instrument label T0..T5 so the realized order is
legible. Expected canonical order: ["T3","T4","T2","T1","T5","T0"].

We exercise the REAL route (TestClient → /chain/build, the actual sort runs)
rather than reimplementing the comparator, and pin the order via the hash chain:
the chain hashes each trade in order and the per-trade hash incorporates the
instrument, so a chain built over the trades in the *expected* order reproduces
the endpoint's hashes hash-for-hash iff the endpoint sorted into that order.
The /chain/build route is pure compute (no DB), so this runs in CI.
"""

from __future__ import annotations

from datetime import UTC, datetime
from decimal import Decimal

from fastapi.testclient import TestClient

from engine.config import get_settings
from engine.main import app
from engine.verification import GENESIS_HASH, Trade, TradeSide, build_chain

client = TestClient(app)


def _auth_header() -> dict[str, str]:
    return {"Authorization": f"Bearer {get_settings().engine_shared_secret}"}


# The fixture, in ORIGINAL INPUT ORDER (index 0..5). Tags chosen so the
# expected canonical order reads as a permutation of the labels.
_FIXTURE: list[dict] = [
    # index0: latest timestamp, exec "X2"
    {"instrument": "T0", "alpaca_exec_id": "X2", "executed_at": "2024-01-02T10:00:00Z"},
    # index1: early timestamp, exec "B"
    {"instrument": "T1", "alpaca_exec_id": "B", "executed_at": "2024-01-01T10:00:00Z"},
    # index2: early timestamp, exec "A" (sorts before "B")
    {"instrument": "T2", "alpaca_exec_id": "A", "executed_at": "2024-01-01T10:00:00Z"},
    # index3: early timestamp, NO exec_id (empty sorts before any non-empty)
    {"instrument": "T3", "alpaca_exec_id": None, "executed_at": "2024-01-01T10:00:00Z"},
    # index4: early timestamp, NO exec_id — ties index3 on (ts, ""), so original
    # input index breaks the tie: index3 before index4.
    {"instrument": "T4", "alpaca_exec_id": None, "executed_at": "2024-01-01T10:00:00Z"},
    # index5: latest timestamp, exec "X1" (sorts before "X2" at the same ts)
    {"instrument": "T5", "alpaca_exec_id": "X1", "executed_at": "2024-01-02T10:00:00Z"},
]

# The single source of truth for the documented canonical ordering.
_EXPECTED_ORDER = ["T3", "T4", "T2", "T1", "T5", "T0"]


def _to_request_trade(spec: dict) -> dict:
    body: dict = {
        "instrument": spec["instrument"],
        "side": "buy",
        "qty": "1",
        "price": "100.00",
        "executed_at": spec["executed_at"],
    }
    if spec["alpaca_exec_id"] is not None:
        body["alpaca_exec_id"] = spec["alpaca_exec_id"]
    return body


def _to_domain_trade(spec: dict) -> Trade:
    return Trade(
        instrument=spec["instrument"],
        side=TradeSide.BUY,
        qty=Decimal("1"),
        price=Decimal("100.00"),
        executed_at=datetime.fromisoformat(spec["executed_at"].replace("Z", "+00:00")).astimezone(UTC),
        alpaca_exec_id=spec["alpaca_exec_id"],
        alpaca_account=None,
    )


def test_engine_canonical_ordering_matches_golden() -> None:
    """The route's sort must yield the documented instrument order.

    Strategy: build the golden chain over the trades arranged in the EXPECTED
    order, then POST the fixture in ORIGINAL order to the real endpoint. If the
    endpoint sorted into the expected order, its hashes (which fold in each
    instrument) equal the golden chain's hashes exactly.
    """
    golden_trades = [_to_domain_trade(_FIXTURE[_idx_of(tag)]) for tag in _EXPECTED_ORDER]
    golden = build_chain(golden_trades, prev_root=GENESIS_HASH)

    resp = client.post(
        "/chain/build",
        json={"trades": [_to_request_trade(s) for s in _FIXTURE]},
        headers=_auth_header(),
    )
    assert resp.status_code == 200, resp.text
    payload = resp.json()

    # Same root and same per-trade hashes ⇒ the endpoint produced exactly the
    # expected canonical ordering of instruments.
    assert payload["root_hash"] == golden.root, (
        "engine canonical order does not match the golden order "
        f"{_EXPECTED_ORDER}"
    )
    endpoint_hashes = [h["hash"] for h in payload["hashes"]]
    assert endpoint_hashes == list(golden.hashes)


def test_engine_canonical_ordering_is_order_independent() -> None:
    """Submitting the same fixture in a shuffled input order must produce the
    same root (the sort is what makes the chain root canonical). The only place
    input order may leak is the empty-exec_id tie (T3 vs T4) — and we preserve
    that fixture's relative T3-before-T4 order in the shuffle so the documented
    tertiary-key behavior (original index) is respected."""
    golden_trades = [_to_domain_trade(_FIXTURE[_idx_of(tag)]) for tag in _EXPECTED_ORDER]
    golden = build_chain(golden_trades, prev_root=GENESIS_HASH)

    # A different INPUT order that keeps index3 (T3) before index4 (T4), since
    # those two tie on (timestamp, exec_id="") and fall back to input index.
    shuffled = [_FIXTURE[i] for i in (3, 4, 0, 5, 2, 1)]
    resp = client.post(
        "/chain/build",
        json={"trades": [_to_request_trade(s) for s in shuffled]},
        headers=_auth_header(),
    )
    assert resp.status_code == 200, resp.text
    assert resp.json()["root_hash"] == golden.root


def _idx_of(tag: str) -> int:
    for i, spec in enumerate(_FIXTURE):
        if spec["instrument"] == tag:
            return i
    raise AssertionError(f"unknown tag {tag}")


def test_expected_order_derivation_is_self_consistent() -> None:
    """Guard the fixture itself: applying the route's documented key by hand to
    the fixture must reproduce _EXPECTED_ORDER. (Sanity check on the test's own
    premises; the endpoint tests above exercise the real comparator.)"""
    ordered = sorted(
        enumerate(_FIXTURE),
        key=lambda pair: (
            pair[1]["executed_at"],
            pair[1]["alpaca_exec_id"] or "",
            pair[0],
        ),
    )
    assert [spec["instrument"] for _, spec in ordered] == _EXPECTED_ORDER
