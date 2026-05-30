"""Smell-test regression for the Stress Lab regime library (`stress/paths.py`).

Each regime is a *single deterministic market path*. Its realized compounded
return must agree in SIGN and rough MAGNITUDE with the documented description —
a crisis/bear/tail path falls (and falls hard enough to be the named crisis),
a bull path rises, and the COVID path is a V that ends near where it started.

This codifies the calibration smell-test from `docs/stress-lab.md` and the
`add-stress-regime` skill. A prior numeric audit caught two regimes whose
realized drift had been silently hijacked by the luck of their seed's Gaussian
draw-sequence mean: the COVID "recovery" sank to ~0.35x start, and the "+26%
bull" compounded to ~-3.5%. These assertions fail loudly if either regresses
(or if a future regime ships mis-calibrated).

Pure functions over the in-code registry — no DB, no network, deterministic.
"""

from __future__ import annotations

import math

from engine.stress.paths import (
    MarketPath,
    get_path,
    list_paths,
)


def _compounded_return(daily_returns: list[float]) -> float:
    """Total compounded return of a daily-return series: prod(1+r) - 1."""
    product = 1.0
    for r in daily_returns:
        product *= 1.0 + r
    return product - 1.0


def _equity_curve(daily_returns: list[float]) -> list[float]:
    """Equity curve from a $1 start, one point per day plus the start point."""
    equity = 1.0
    curve = [1.0]
    for r in daily_returns:
        equity *= 1.0 + r
        curve.append(equity)
    return curve


def _max_drawdown(daily_returns: list[float]) -> float:
    """Peak-to-trough max drawdown as a positive fraction."""
    peak = 1.0
    mdd = 0.0
    for equity in _equity_curve(daily_returns):
        peak = max(peak, equity)
        if peak > 0:
            mdd = max(mdd, (peak - equity) / peak)
    return mdd


# --- determinism -----------------------------------------------------------


def test_paths_are_deterministic() -> None:
    """Same registry, called twice, must yield byte-identical return series.
    The engine cache assumes a regime always produces the same path."""
    first = {p.regime_id: list(p.daily_returns) for p in list_paths()}
    second = {p.regime_id: list(p.daily_returns) for p in list_paths()}
    assert first == second


def test_registry_ids_are_unique_and_nonempty() -> None:
    paths = list_paths()
    ids = [p.regime_id for p in paths]
    assert len(ids) == len(set(ids)), "regime_ids must be unique"
    for p in paths:
        assert p.regime_id, "regime_id must be non-empty"
        assert p.daily_returns, f"{p.regime_id} has no daily returns"
        assert isinstance(p, MarketPath)
        # No NaN/Inf can leak into the simulator.
        assert all(math.isfinite(r) for r in p.daily_returns), p.regime_id


# --- per-regime smell-test -------------------------------------------------
#
# Bounds are intentionally wide bands, not point pins: they assert the SIGN and
# rough MAGNITUDE the label promises without freezing the exact path (which is
# free to wiggle as long as it still reads like the documented regime).


def test_gfc_2008_is_a_severe_crisis() -> None:
    """2008 GFC: deep negative year with a major drawdown."""
    path = get_path("gfc-2008")
    assert path is not None
    ret = _compounded_return(path.daily_returns)
    assert ret < -0.20, f"GFC must be a severe loss, got {ret:.2%}"
    assert _max_drawdown(path.daily_returns) > 0.30


def test_covid_2020_is_a_v_that_ends_near_start() -> None:
    """COVID: a deep crash trough followed by a recovery back to roughly the
    pre-crash level. The defining shape is the V — a deep trough early, an end
    near the start. The exact end multiple is calibrated to ~0.97x (recovers
    the crash without printing a fresh all-time high)."""
    path = get_path("covid-2020")
    assert path is not None
    curve = _equity_curve(path.daily_returns)
    trough = min(curve)
    trough_day = curve.index(trough)
    end = curve[-1]

    # Deep crash early in the window...
    assert trough < 0.55, f"COVID crash too shallow: trough={trough:.3f}"
    assert trough_day < len(curve) // 2, "trough should be in the first half (crash, not slow bleed)"
    # ...then a V that recovers to near the start.
    assert 0.85 <= end <= 1.05, f"COVID must end near pre-crash start, got {end:.3f}x"
    # The recovery off the trough must be substantial (this is what the
    # seed-mean bug destroyed: the old path ended *below* its trough region).
    assert end > trough + 0.40, "must stage a real recovery off the trough"
    # Overall compounded return is roughly flat (end near start).
    overall = _compounded_return(path.daily_returns)
    assert -0.15 <= overall <= 0.10, f"COVID overall return should be ~flat, got {overall:.2%}"


def test_black_monday_1987_is_a_negative_tail() -> None:
    """1987: a single -20% gap dominates; the path ends down on the year."""
    path = get_path("black-monday-1987")
    assert path is not None
    ret = _compounded_return(path.daily_returns)
    assert ret < 0.0, f"Black Monday year should end negative, got {ret:.2%}"
    # The defining one-day gap must be present and severe.
    assert min(path.daily_returns) < -0.15, "the -20% Black Monday gap must be in the series"


def test_bull_1995_99_clearly_rises() -> None:
    """Secular bull: a clearly positive compounded return consistent with the
    '+26% annualized' label, with a shallow drawdown (low-vol uptrend)."""
    path = get_path("bull-1995-99")
    assert path is not None
    ret = _compounded_return(path.daily_returns)
    assert ret > 0.15, f"Bull regime must clearly rise, got {ret:.2%}"
    # A trending low-vol bull shouldn't carry a crisis-sized drawdown.
    assert _max_drawdown(path.daily_returns) < 0.15


def test_sideways_2015_grinds_negative_to_flat() -> None:
    """Choppy sideways: near-zero-to-negative drift, no bull-sized gain."""
    path = get_path("sideways-2015")
    assert path is not None
    ret = _compounded_return(path.daily_returns)
    # It must NOT look like a bull; the chop wears a long-biased book down.
    assert ret < 0.10, f"sideways must not read as a bull, got {ret:.2%}"


def test_vol_spike_is_negative_with_a_regime_change() -> None:
    """Calm-then-spike: the second-half vol jump pulls the path negative, and
    the realized second-half volatility is materially higher than the first."""
    path = get_path("vol-spike")
    assert path is not None
    ret = _compounded_return(path.daily_returns)
    assert ret < 0.0, f"vol-spike should end negative, got {ret:.2%}"

    returns = path.daily_returns
    half = len(returns) // 2
    first_half = returns[:half]
    second_half = returns[half:]
    sd1 = (sum((r - sum(first_half) / len(first_half)) ** 2 for r in first_half) / len(first_half)) ** 0.5
    sd2 = (sum((r - sum(second_half) / len(second_half)) ** 2 for r in second_half) / len(second_half)) ** 0.5
    assert sd2 > sd1 * 1.5, "second-half volatility must visibly spike"


def test_every_regime_has_correct_return_sign() -> None:
    """One consolidated guard: the sign of every regime's compounded return
    must match its documented direction. This is the single assertion most
    likely to catch a future mis-calibration where a crisis prints positive
    (the v1 simulator bug) or a bull prints negative (the seed-mean bug)."""
    # (regime_id, expected_sign) where +1 means must be > 0, -1 means must be < 0.
    expected = {
        "gfc-2008": -1,
        "black-monday-1987": -1,
        "sideways-2015": -1,
        "vol-spike": -1,
        "bull-1995-99": +1,
    }
    by_id = {p.regime_id: p for p in list_paths()}
    for regime_id, sign in expected.items():
        path = by_id.get(regime_id)
        assert path is not None, f"missing regime {regime_id}"
        ret = _compounded_return(path.daily_returns)
        if sign > 0:
            assert ret > 0, f"{regime_id} should be positive, got {ret:.2%}"
        else:
            assert ret < 0, f"{regime_id} should be negative, got {ret:.2%}"

    # COVID is special-cased: it ends near start (a V), so it is neither a
    # clean bull nor a clean bear — asserted in its own test above.
    covid = by_id.get("covid-2020")
    assert covid is not None
    assert abs(_compounded_return(covid.daily_returns)) < 0.15
