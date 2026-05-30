"""Tests for the security guards we added to the public engine routes.

These exist to keep the recently-applied hardening honest:

  - /mirror rejects NaN / Infinity / overflow allocation_usd
  - /verify rejects oversized slugs before they hit Postgres
  - /chain/build rejects malformed prev_root and oversized trade lists
  - The HTTP middleware refuses giant Content-Length declarations

A future PR that walks any of these back should turn this file red.
"""

from __future__ import annotations

import math

from fastapi.testclient import TestClient

from engine.config import get_settings
from engine.main import _MAX_BODY_BYTES, app

client = TestClient(app)


def _auth_header() -> dict[str, str]:
    return {"Authorization": f"Bearer {get_settings().engine_shared_secret}"}


# ---- /mirror -------------------------------------------------------------


def test_mirror_rejects_nan_allocation() -> None:
    """NaN passes `<= 0` and `> 0` both, so without a finiteness check it
    would slip past the validation and hit Decimal('NaN') downstream."""
    nan = math.nan
    resp = client.get(f"/mirror/some-slug?allocation_usd={nan}")
    # Either we get 400 from our explicit check or 422 from FastAPI's
    # float-parsing — both are acceptable refusals. What's NOT acceptable
    # is a 200 / 500 from downstream Decimal blowing up.
    assert resp.status_code in (400, 422)


def test_mirror_rejects_infinite_allocation() -> None:
    resp = client.get("/mirror/some-slug?allocation_usd=Infinity")
    assert resp.status_code in (400, 422)


def test_mirror_rejects_negative_allocation() -> None:
    resp = client.get("/mirror/some-slug?allocation_usd=-1")
    assert resp.status_code == 400


def test_mirror_rejects_zero_allocation() -> None:
    resp = client.get("/mirror/some-slug?allocation_usd=0")
    assert resp.status_code == 400


def test_mirror_rejects_giant_allocation() -> None:
    """A trillion-trillion dollar simulation isn't a use case; cap it."""
    resp = client.get("/mirror/some-slug?allocation_usd=1e30")
    assert resp.status_code == 400


def test_mirror_rejects_oversized_slug() -> None:
    """DB column is 80 chars; the path-param entry point must enforce it."""
    huge_slug = "a" * 200
    resp = client.get(f"/mirror/{huge_slug}")
    assert resp.status_code == 400


# ---- /verify -------------------------------------------------------------


def test_verify_rejects_oversized_slug() -> None:
    huge_slug = "b" * 200
    resp = client.get(f"/verify/{huge_slug}")
    assert resp.status_code == 400


# ---- slug charset (defense-in-depth, mirrors the web BFF's ^[a-z0-9-]+$) ----
# The engine's public routes are reachable directly if the port is exposed, so
# they enforce the same slug shape the web layer guarantees rather than trusting
# the caller. A malformed slug must 400 early — never fan out into a DB lookup.


def test_verify_rejects_malformed_slug() -> None:
    # Uppercase + underscore are valid URL path chars but invalid trader slugs.
    resp = client.get("/verify/Not_A_Slug")
    assert resp.status_code == 400


def test_mirror_rejects_malformed_slug() -> None:
    resp = client.get("/mirror/Not_A_Slug?allocation_usd=1000")
    assert resp.status_code == 400


def test_stress_run_rejects_malformed_slug() -> None:
    # Length-valid for Pydantic but charset-invalid: must hit the slug guard
    # (400), not a 404/422 — proving the engine shape-checks the slug itself.
    resp = client.post(
        "/stress/run", json={"trader_slug": "Bad_Slug", "regime_id": "gfc-2008"}
    )
    assert resp.status_code == 400


def test_stress_compare_rejects_malformed_slug() -> None:
    resp = client.post("/stress/compare", json={"trader_slug": "Bad_Slug"})
    assert resp.status_code == 400


def test_stress_interview_rejects_malformed_slug() -> None:
    resp = client.post(
        "/stress/interview", json={"trader_slug": "Bad_Slug", "today_return": -0.05}
    )
    assert resp.status_code == 400


# ---- /chain/build --------------------------------------------------------


def test_chain_build_rejects_bad_hex_prev_root() -> None:
    """prev_root must be valid hex SHA-256. A length-correct but
    non-hex string would otherwise hit hash_trade()'s ValueError path
    with a 500 instead of a clean 400."""
    body = {
        "trades": [
            {
                "instrument": "AAPL",
                "side": "buy",
                "qty": "10",
                "price": "100",
                "executed_at": "2026-01-01T14:30:00Z",
            }
        ],
        "prev_root": "z" * 64,  # 64 chars, not hex
    }
    resp = client.post("/chain/build", json=body, headers=_auth_header())
    assert resp.status_code == 400
    assert "hex" in resp.json()["detail"].lower()


def test_chain_build_rejects_short_prev_root() -> None:
    """min_length=64 catches the truncated case at Pydantic-validation time."""
    body = {
        "trades": [
            {
                "instrument": "AAPL",
                "side": "buy",
                "qty": "10",
                "price": "100",
                "executed_at": "2026-01-01T14:30:00Z",
            }
        ],
        "prev_root": "0" * 32,  # half-length
    }
    resp = client.post("/chain/build", json=body, headers=_auth_header())
    assert resp.status_code == 422  # Pydantic validation error


def test_chain_build_rejects_oversized_trade_list() -> None:
    """The trader-onboarding schema caps `expectedTradeCount` at 10K; the
    engine route mirrors that."""
    one_trade = {
        "instrument": "AAPL",
        "side": "buy",
        "qty": "10",
        "price": "100",
        "executed_at": "2026-01-01T14:30:00Z",
    }
    body = {"trades": [one_trade] * 10_001}
    resp = client.post("/chain/build", json=body, headers=_auth_header())
    assert resp.status_code == 422  # Pydantic max_length


# ---- Body size middleware ------------------------------------------------


def test_body_size_middleware_rejects_oversized_declared_length() -> None:
    """A Content-Length header above the cap is refused before the route
    handler runs — even when the actual body is small. That's the point:
    we never want to buffer a multi-GB body in memory."""
    resp = client.post(
        "/chain/build",
        headers={
            **_auth_header(),
            "Content-Length": str(_MAX_BODY_BYTES + 1),
            "Content-Type": "application/json",
        },
        content=b"{}",
    )
    assert resp.status_code == 413


def test_body_size_middleware_accepts_normal_payload() -> None:
    """The cap must not block legitimate traffic — a tiny POST sails through."""
    body = {
        "trades": [
            {
                "instrument": "AAPL",
                "side": "buy",
                "qty": "10",
                "price": "100",
                "executed_at": "2026-01-01T14:30:00Z",
            }
        ]
    }
    resp = client.post("/chain/build", json=body, headers=_auth_header())
    assert resp.status_code == 200
