"""Tests for the custom (user-defined) stress regime builder.

Custom regimes are ephemeral: a parameter set (annualized drift + vol + optional
one-day shocks) is canonicalized, turned into a deterministic MarketPath, and
simulated on the fly — nothing is persisted. These tests cover the pure pieces
(no DB, so they run in the Postgres-less engine CI job):

  - canonical_custom_spec clamps every field into the supported range,
  - the regime id is deterministic and depends only on path-shaping params,
  - build_custom_path is deterministic and honors the spec,
  - a custom path flows through the real simulator + persona panel end-to-end.
"""

from __future__ import annotations

import statistics
from datetime import UTC, datetime, timedelta
from decimal import Decimal

import pytest

from engine.stress import (
    build_custom_path,
    canonical_custom_spec,
    custom_regime_id,
    derive_dna,
    evaluate_panel,
    simulate,
)
from engine.stress.paths import (
    CUSTOM_MAX_ABS_MU,
    CUSTOM_MAX_ABS_SHOCK,
    CUSTOM_MAX_DAYS,
    CUSTOM_MAX_SHOCKS,
    CUSTOM_MAX_SIGMA,
    CUSTOM_MIN_DAYS,
    CUSTOM_MIN_SIGMA,
)
from engine.verification import GENESIS_HASH, Trade, TradeSide, build_chain


def _make_trades(n_round_trips: int = 8) -> list[Trade]:
    """A deterministic list of profitable round-trips, enough to derive a DNA."""
    base = datetime(2024, 1, 2, 15, 30, tzinfo=UTC)
    trades: list[Trade] = []
    for i in range(n_round_trips):
        buy_price = Decimal(100 + i).quantize(Decimal("0.01"))
        sell_price = (buy_price * Decimal("1.02")).quantize(Decimal("0.01"))
        trades.append(
            Trade(
                instrument="AAPL",
                side=TradeSide("buy"),
                qty=Decimal("10"),
                price=buy_price,
                executed_at=base + timedelta(days=i * 3),
                alpaca_exec_id=f"e{i}",
                alpaca_account="PA1",
            )
        )
        trades.append(
            Trade(
                instrument="AAPL",
                side=TradeSide("sell"),
                qty=Decimal("10"),
                price=sell_price,
                executed_at=base + timedelta(days=i * 3 + 1),
                alpaca_exec_id=f"x{i}",
                alpaca_account="PA1",
            )
        )
    return trades


# -----------------------------------------------------------------------------
# canonical_custom_spec — clamping & cleaning
# -----------------------------------------------------------------------------


def test_canonical_clamps_scalar_params() -> None:
    spec = canonical_custom_spec(mu=99.0, sigma=99.0, days=10_000)
    assert spec.mu == CUSTOM_MAX_ABS_MU
    assert spec.sigma == CUSTOM_MAX_SIGMA
    assert spec.days == CUSTOM_MAX_DAYS

    spec_lo = canonical_custom_spec(mu=-99.0, sigma=0.0, days=1)
    assert spec_lo.mu == -CUSTOM_MAX_ABS_MU
    assert spec_lo.sigma == CUSTOM_MIN_SIGMA
    assert spec_lo.days == CUSTOM_MIN_DAYS


def test_canonical_cleans_shocks() -> None:
    spec = canonical_custom_spec(
        mu=0.0,
        sigma=0.2,
        days=100,
        # day 10 appears twice (later wins), day 200 is out of range (dropped),
        # day 5's magnitude is over the cap (clamped).
        shocks=[(10, -0.9), (10, -0.1), (200, -0.3), (5, 0.6)],
    )
    days = [d for d, _ in spec.shocks]
    assert days == [5, 10]  # sorted by day, out-of-range dropped, deduped
    assert spec.shocks[0][1] == pytest.approx(CUSTOM_MAX_ABS_SHOCK)  # 0.6 -> +0.40
    assert spec.shocks[1][1] == pytest.approx(-0.1)  # dedup kept the later entry


def test_canonical_caps_shock_count() -> None:
    raw = [(i, -0.05 - i * 0.001) for i in range(CUSTOM_MAX_SHOCKS + 8)]
    spec = canonical_custom_spec(mu=0.0, sigma=0.2, days=300, shocks=raw)
    assert len(spec.shocks) == CUSTOM_MAX_SHOCKS
    # Whatever survives the cap is ordered by day.
    days = [d for d, _ in spec.shocks]
    assert days == sorted(days)


def test_canonical_default_name_and_description() -> None:
    spec = canonical_custom_spec(mu=0.1, sigma=0.2, days=252)
    assert spec.name == "Custom regime"
    assert "annualized drift" in spec.description
    custom = canonical_custom_spec(
        mu=0.1, sigma=0.2, days=252, name="  My Bear  ", description="  hand-written  "
    )
    assert custom.name == "My Bear"  # trimmed
    assert custom.description == "hand-written"


# -----------------------------------------------------------------------------
# custom_regime_id — deterministic, params-only
# -----------------------------------------------------------------------------


def test_regime_id_is_deterministic_and_param_sensitive() -> None:
    a = canonical_custom_spec(mu=0.1, sigma=0.2, days=252)
    b = canonical_custom_spec(mu=0.1, sigma=0.2, days=252)
    assert a.regime_id == b.regime_id
    assert a.regime_id.startswith("custom-")

    # name / description must NOT change the id (they don't change the sim).
    named = canonical_custom_spec(mu=0.1, sigma=0.2, days=252, name="X", description="Y")
    assert named.regime_id == a.regime_id

    # A path-shaping parameter must change it.
    assert canonical_custom_spec(mu=0.11, sigma=0.2, days=252).regime_id != a.regime_id
    assert canonical_custom_spec(mu=0.1, sigma=0.25, days=252).regime_id != a.regime_id
    assert custom_regime_id(a) == a.regime_id


# -----------------------------------------------------------------------------
# build_custom_path — deterministic MarketPath honoring the spec
# -----------------------------------------------------------------------------


def test_build_custom_path_contract() -> None:
    spec = canonical_custom_spec(mu=-0.3, sigma=0.4, days=120, shocks=[(30, -0.2)])
    p1 = build_custom_path(spec)
    p2 = build_custom_path(spec)
    assert p1.daily_returns == p2.daily_returns  # deterministic
    assert p1.days == 120
    assert p1.flavor == "synthetic"
    assert p1.regime_id == spec.regime_id
    assert len(p1.annotations) == 1  # one shock -> one annotation
    assert p1.annotations[0][0] == 30


def test_build_custom_path_applies_shock() -> None:
    # sigma=0.2 gives ordinary daily moves around +/-3%; a -40% shock at day 50
    # must dwarf them, confirming the shock is wired through to the series.
    spec = canonical_custom_spec(mu=0.0, sigma=0.2, days=100, shocks=[(50, -0.4)])
    path = build_custom_path(spec)
    assert path.daily_returns[50] < -0.3


def test_demean_makes_mean_return_match_drift() -> None:
    # With the default demean=True the Gaussian draws are recentered, so the
    # arithmetic mean of the daily returns equals the GBM drift exactly.
    mu, sigma, days = 0.5, 0.2, 252
    spec = canonical_custom_spec(mu=mu, sigma=sigma, days=days)  # no shocks
    path = build_custom_path(spec)
    expected_daily_drift = (mu - 0.5 * sigma * sigma) / 252.0
    assert statistics.fmean(path.daily_returns) == pytest.approx(expected_daily_drift, abs=1e-9)


# -----------------------------------------------------------------------------
# End-to-end: a custom path through the real simulator + persona panel
# -----------------------------------------------------------------------------


def test_custom_path_runs_through_simulator() -> None:
    trades = _make_trades()
    chain_root = build_chain(trades, prev_root=GENESIS_HASH).root
    dna = derive_dna(trades, "demo", chain_root)

    spec = canonical_custom_spec(
        mu=-0.4, sigma=0.5, days=180, shocks=[(60, -0.25)], name="My bear"
    )
    path = build_custom_path(spec)
    result = simulate(dna, path)

    assert result.regime_id == spec.regime_id
    assert len(result.equity_curve) == spec.days + 1
    assert len(result.drawdown_curve) == spec.days + 1
    assert len(result.notional_curve) == spec.days + 1
    # Equity is floored at zero in the simulator, so total_return can't be < -1.
    assert result.total_return >= -1.0
    assert all(v >= 0.0 for v in result.equity_curve)
    assert result.narrative
    assert "My bear" in result.narrative

    # The persona panel reads the same result dict the route serves.
    result_dict = result.to_dict()
    panel = evaluate_panel(result_dict).to_dict()
    assert "diversity" in panel
    assert "consensus" in panel
