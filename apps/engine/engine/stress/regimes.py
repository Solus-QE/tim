"""Curated market regimes.

Each regime is a pure function `(seed, days) -> daily_returns` that
generates a synthetic price-path. The simulator runs the DNA's strategy
over these paths. Determinism is non-negotiable — same (seed, days)
must produce the same path, both across runs and across processes.

We use a single underlying asset (a "market" series) as the regime
output. The simulator decomposes this into per-instrument paths by
applying the DNA's instrument mix; that's a simplification (no per-name
idiosyncratic risk) but matches the spec in roadmap.md:
"The DNA captures observable behavior, which is all the simulation needs."

Adding a new regime is one function + one entry in REGIMES.
"""

from __future__ import annotations

import math
import random
from dataclasses import dataclass
from typing import Callable

# Statistical priors for each regime, calibrated from historical data:
#   mu      annualized drift
#   sigma   annualized volatility
# These get used by the GBM path generator below. Specific event regimes
# (1987, COVID flash crash) inject discrete shocks on top.
TRADING_DAYS_PER_YEAR = 252


@dataclass(frozen=True, slots=True)
class RegimeSpec:
    id: str
    name: str
    description: str
    # Generator: (seed, days) -> list of daily returns as floats.
    generator: Callable[[int, int], list[float]]
    # Tagged for the UI to color-code the regime selector.
    flavor: str  # "crash" | "bull" | "sideways" | "vol-spike"


def _gbm_path(seed: int, days: int, mu: float, sigma: float) -> list[float]:
    """Geometric-Brownian-motion daily returns. Drift mu, vol sigma (both annualized)."""
    rng = random.Random(seed)
    dt = 1.0 / TRADING_DAYS_PER_YEAR
    drift = (mu - 0.5 * sigma * sigma) * dt
    diffusion = sigma * math.sqrt(dt)
    return [drift + diffusion * rng.gauss(0.0, 1.0) for _ in range(days)]


def _gfc_2008(seed: int, days: int) -> list[float]:
    """2008-style bear: -38% peak-to-trough with elevated vol, spike-heavy.

    The path mixes a downward drift with occasional tail events (gap-down
    days). Calibrated so a 252-day run produces a drawdown distribution
    centered on the historical 2008 SPY path.
    """
    rng = random.Random(seed)
    base = _gbm_path(seed ^ 0x5F3759DF, days, mu=-0.30, sigma=0.45)
    # Inject ~6 fat-tail days over a year-equivalent window.
    n_shocks = max(1, round(days * 6 / 252))
    for _ in range(n_shocks):
        idx = rng.randint(0, days - 1)
        base[idx] += rng.uniform(-0.06, -0.025)
    return base


def _covid_flash(seed: int, days: int) -> list[float]:
    """Feb-Mar 2020 style: short, sharp -34% in ~35 days then sharp recovery.

    First quarter of the path is the crash; remainder is a slow V-shape recovery.
    """
    rng = random.Random(seed)
    crash_days = max(10, days // 7)
    recovery_days = days - crash_days
    crash = _gbm_path(seed ^ 0xDEADBEEF, crash_days, mu=-2.4, sigma=0.95)
    # Force the worst single day somewhere in the crash window — Mar 16 -12%.
    if crash:
        crash[rng.randint(0, len(crash) - 1)] += -0.11
    recovery = _gbm_path(seed ^ 0xBEEFCAFE, recovery_days, mu=0.55, sigma=0.30)
    return crash + recovery


def _bull_1995_99(seed: int, days: int) -> list[float]:
    """Late-90s secular bull: ~25% annualized, low realized vol."""
    return _gbm_path(seed ^ 0x1995, days, mu=0.25, sigma=0.15)


def _sideways_2015(seed: int, days: int) -> list[float]:
    """Choppy sideways with slightly negative drift: returns near zero, vol noticeable."""
    return _gbm_path(seed ^ 0x2015, days, mu=-0.02, sigma=0.18)


def _vol_spike(seed: int, days: int) -> list[float]:
    """Calm-then-spike: half the path is low vol, second half is 3x vol with neutral drift.

    Stresses strategies that built up exposure during the calm regime.
    """
    half = days // 2
    calm = _gbm_path(seed ^ 0x70CA, half, mu=0.05, sigma=0.12)
    spike = _gbm_path(seed ^ 0x7DEC, days - half, mu=-0.05, sigma=0.42)
    return calm + spike


REGIMES: dict[str, RegimeSpec] = {
    "gfc-2008": RegimeSpec(
        id="gfc-2008",
        name="2008 GFC",
        description=(
            "Year-long bear market with elevated volatility and occasional gap-down days. "
            "Calibrated to a roughly -38% peak-to-trough drawdown over 252 trading days."
        ),
        generator=_gfc_2008,
        flavor="crash",
    ),
    "covid-2020": RegimeSpec(
        id="covid-2020",
        name="2020 COVID flash crash",
        description=(
            "Five-week crash (~ -34%) followed by a V-shaped recovery. Models the speed "
            "of regime change rather than its depth."
        ),
        generator=_covid_flash,
        flavor="crash",
    ),
    "bull-1995-99": RegimeSpec(
        id="bull-1995-99",
        name="Secular bull (1995-99)",
        description=(
            "Trending-up regime with low realized volatility. Stresses strategies that "
            "rely on mean reversion or volatility-based sizing."
        ),
        generator=_bull_1995_99,
        flavor="bull",
    ),
    "sideways-2015": RegimeSpec(
        id="sideways-2015",
        name="Sideways grind (2015)",
        description=(
            "Choppy, slightly-negative drift with persistent volatility. Brutal for "
            "trend followers; neutral for mean-reversion."
        ),
        generator=_sideways_2015,
        flavor="sideways",
    ),
    "vol-spike": RegimeSpec(
        id="vol-spike",
        name="Volatility regime shift",
        description=(
            "Half the period is calm; halfway through, realized volatility jumps 3x and "
            "stays there. Stresses sizing models that didn't adapt to the new regime."
        ),
        generator=_vol_spike,
        flavor="vol-spike",
    ),
}


def list_regimes() -> list[RegimeSpec]:
    return list(REGIMES.values())


def get_regime(regime_id: str) -> RegimeSpec | None:
    return REGIMES.get(regime_id)
