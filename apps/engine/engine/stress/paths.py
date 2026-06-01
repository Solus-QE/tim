"""Single deterministic market paths for stress simulation.

Two flavors:

- **Historical-calibrated** (named events like 2008 GFC, COVID flash crash,
  1987 Black Monday): a deterministic synthetic series whose drift, vol,
  and tail shape are tuned to match the published statistics of the
  actual historical event. We don't ship literal SPY daily-return data
  (no network/data dependency, and historical replay's marginal accuracy
  isn't worth the bundling cost), but the series is honest about being a
  calibrated stylization, and the resulting stress is shaped like the
  real event: a 2008 path produces a ~30-50% drawdown with elevated vol,
  not a Monte Carlo expectation around that.

- **Synthetic** (bull / sideways / vol-spike): a deterministic GBM-with-shocks
  series from a fixed seed. These aren't tied to a single historical event;
  they exist to stress strategies under conditions that have happened in
  other periods.

Every regime returns a *single path*, not a distribution. The simulator
runs one path per regime and produces one equity curve. That's the
inversion that distinguishes this from Monte Carlo: no aggregation, no
P10/P90, just "this is what happens day-by-day."
"""

from __future__ import annotations

import hashlib
import math
import random
from dataclasses import dataclass
from typing import Literal

PathFlavor = Literal["historical-calibrated", "synthetic", "shock"]


@dataclass(frozen=True, slots=True)
class MarketPath:
    """A single deterministic daily-return series."""

    regime_id: str
    name: str
    description: str
    flavor: PathFlavor
    # Notable events to surface in the UI/narrative. Pairs of (day_index, label).
    annotations: list[tuple[int, str]]
    daily_returns: list[float]

    @property
    def days(self) -> int:
        return len(self.daily_returns)


# ----------------------------------------------------------------------------
# Generator helpers — deterministic given seed + parameters.
# ----------------------------------------------------------------------------


def _gbm_path(
    seed: int, days: int, mu: float, sigma: float, *, demean: bool = False
) -> list[float]:
    """Geometric-Brownian-motion daily returns from a fixed seed.

    With ``demean=False`` (default) this is a literal seeded GBM: the realized
    drift of any one path is the *intended* drift plus the luck of that seed's
    Gaussian-draw sample mean. For short windows that luck can dominate — a
    single unlucky seed can flip a documented "+26% bull" into a decline (see
    the audit on `bull-1995-99` and the COVID recovery phase).

    With ``demean=True`` the Gaussian draws are recentered so their sample mean
    is exactly zero before the diffusion term is applied. Realized drift then
    equals the intended ``mu * T`` deterministically, while the *texture* of the
    path (the relative shape of the wiggles) is preserved — we only remove the
    spurious constant offset, not the volatility. Still fully deterministic:
    same seed + params -> same path, every call.
    """
    rng = random.Random(seed)
    dt = 1.0 / 252.0
    drift = (mu - 0.5 * sigma * sigma) * dt
    diffusion = sigma * math.sqrt(dt)
    z = [rng.gauss(0.0, 1.0) for _ in range(days)]
    if demean and z:
        z_mean = sum(z) / len(z)
        z = [zi - z_mean for zi in z]
    return [drift + diffusion * zi for zi in z]


def _inject_shocks(
    path: list[float], shocks: list[tuple[int, float]]
) -> list[float]:
    """Apply additive shocks at specific day indices. Returns a new list."""
    out = list(path)
    for day, magnitude in shocks:
        if 0 <= day < len(out):
            out[day] = out[day] + magnitude
    return out


def _anchor_segment(returns: list[float], target_total_return: float) -> list[float]:
    """Re-anchor a daily-return segment so it compounds to an exact endpoint,
    preserving the segment's volatility texture.

    The realized drift of a seeded GBM segment is hostage to its own draws; for
    a short window that can leave a "recovery" landing far from where the
    documented event actually ended. This adds a single constant in log-space
    to every day so the *product* of (1+r) hits ``1 + target_total_return``,
    while the relative day-to-day wiggles (the texture that makes the path read
    like the event) are untouched. Fully deterministic — a closed-form shift of
    a deterministic input. Returns a new list.
    """
    n = len(returns)
    if n == 0:
        return []
    realized_log = sum(math.log1p(r) for r in returns)
    target_log = math.log1p(target_total_return)
    adjust = (target_log - realized_log) / n
    return [math.expm1(math.log1p(r) + adjust) for r in returns]


# ----------------------------------------------------------------------------
# Historical-calibrated paths. Calibration notes in each generator.
# ----------------------------------------------------------------------------


def _gfc_2008() -> MarketPath:
    """2008 Global Financial Crisis.

    Statistical target (matches the published SPY 2008 record):
      - 12-month total return: approximately -37%
      - Peak drawdown: approximately -48%
      - Realized annualized vol: approximately 41% (spiked to ~80% in Oct)
      - Most violent week: Oct 6-10 (Lehman aftermath)

    The path is GBM (mu=-0.32, sigma=0.41) with calibrated shocks placed at
    the known event days. Same seed every call.
    """
    days = 252
    path = _gbm_path(seed=20080915, days=days, mu=-0.32, sigma=0.41)
    # Sep 15 (Lehman) ≈ trading day 175. Then Oct 6-10 cluster.
    shocks: list[tuple[int, float]] = [
        (175, -0.045),  # Sep 15: Lehman files
        (190, -0.038),  # Oct 6: panic begins
        (193, -0.090),  # Oct 9: -7.6% close
        (194, +0.045),  # Oct 13: massive bounce
        (200, -0.057),  # Oct 22: secondary decline
        (215, -0.041),  # Nov 12: GM crisis
        (220, -0.052),  # Nov 19: bear capitulation
        (240, +0.052),  # Late Dec: year-end relief rally
    ]
    annotations = [
        (175, "Sep 15: Lehman Brothers bankruptcy"),
        (193, "Oct 9: panic close, -7.6% on the day"),
        (220, "Nov 19: bear capitulation, peak realized vol"),
        (240, "Late Dec: year-end relief rally"),
    ]
    return MarketPath(
        regime_id="gfc-2008",
        name="2008 Global Financial Crisis",
        description=(
            "Calendar-year 2008. Calibrated to match the published SPY record: "
            "approximately -37% total return, peak drawdown near -48%, realized "
            "annualized volatility around 41% with a spike near 80% in October."
        ),
        flavor="historical-calibrated",
        annotations=annotations,
        daily_returns=path
        if (path := _inject_shocks(path, shocks))
        else [],
    )


def _covid_2020() -> MarketPath:
    """2020 COVID flash crash + recovery.

    Statistical target:
      - Feb 19 to Mar 23: -34% peak-to-trough in 23 trading days
      - Mar 16: -12% single day (worst since 1987)
      - Mar 12: -9.5% single day
      - Late March to August: V-shaped recovery back to highs
    """
    days = 130  # mid-Feb 2020 through mid-Aug 2020
    # Phase 1: pre-crash calm (days 0-7), mild grind up
    pre = _gbm_path(seed=20200219, days=8, mu=0.18, sigma=0.10)
    # Phase 2: the crash (days 8-30), brutal vol
    crash = _gbm_path(seed=20200223, days=23, mu=-3.6, sigma=1.10)
    # Phase 3: recovery (days 31-129). De-meaned (kills the seed's spurious
    # drift; the raw seed=20200401 draws averaged ~-0.28 sigma) and then
    # endpoint-anchored so the documented V-shaped recovery actually returns
    # to pre-crash levels. Without the anchor the recovery drift (mu=0.65 over
    # ~0.4yr) can only climb ~1.3x off the trough — nowhere near a V back to
    # the ~1.0 pre-crash peak — so the path ended at ~0.35x start, the opposite
    # of "recovery." The anchor distributes a constant log-space shift across
    # the recovery days; the diffusion texture (the day-to-day wiggle that
    # makes it read like spring 2020) is preserved.
    recovery = _gbm_path(seed=20200401, days=days - 31, mu=0.65, sigma=0.30, demean=True)
    # Shocks split by phase so the recovery can be anchored in isolation. The
    # crash-region shocks (days 8-30) bite the crash; the lone recovery-region
    # shock (day 50, an early-April relief rally) rides inside the recovery
    # segment and is absorbed by the anchor.
    crash_shocks: list[tuple[int, float]] = [
        (15, -0.055),  # Feb 27
        (19, -0.075),  # Mar 9 (Saudi-Russia + virus)
        (21, -0.095),  # Mar 12
        (24, -0.120),  # Mar 16: worst day since 1987
        (28, +0.094),  # Mar 24: bounce
    ]
    pre_crash = _inject_shocks(pre + crash, crash_shocks)
    # Pre-crash peak = the high water mark of the calm phase before the crash;
    # that's the level the V recovers toward.
    level = 1.0
    pre_crash_peak = 1.0
    for r in pre_crash[:8]:
        level *= 1.0 + r
        pre_crash_peak = max(pre_crash_peak, level)
    end_of_crash = 1.0
    for r in pre_crash:
        end_of_crash *= 1.0 + r
    # Anchor the recovery (incl. its day-50 shock) to land just under the
    # pre-crash peak — a V that recovers ~the crash but doesn't print a fresh
    # all-time high (real SPY reclaimed the Feb high only in mid-Aug; we close
    # at ~97% of it). Target is expressed as the recovery segment's own total
    # return, i.e. (target_end_level / end_of_crash) - 1.
    recovery = _inject_shocks(recovery, [(50 - 31, +0.067)])  # Apr 6, segment-local index
    target_end_level = 0.97 * pre_crash_peak
    recovery = _anchor_segment(recovery, (target_end_level / end_of_crash) - 1.0)
    path = pre_crash + recovery
    annotations = [
        (8, "Feb 24: first major decline"),
        (24, "Mar 16: -12% (worst day since 1987)"),
        (28, "Mar 24: V-shape begins"),
        (90, "Jun: recovery near pre-crash levels"),
    ]
    return MarketPath(
        regime_id="covid-2020",
        name="2020 COVID flash crash + recovery",
        description=(
            "Feb 19 — Aug 14, 2020. Calibrated to the published SPY record: "
            "5-week crash of approximately -34%, including a -12% single day "
            "on Mar 16; V-shaped recovery to pre-crash levels by August."
        ),
        flavor="historical-calibrated",
        annotations=annotations,
        daily_returns=path,
    )


def _black_monday_1987() -> MarketPath:
    """1987 — anchored on the Oct 19 Black Monday gap.

    Statistical target:
      - Oct 19: -20.4% single day (the single largest one-day decline)
      - Mostly calm year otherwise; the entire stress is the gap
    """
    days = 252
    base = _gbm_path(seed=19871019, days=days, mu=0.05, sigma=0.16)
    # Anchor Black Monday at trading day 198.
    shocks: list[tuple[int, float]] = [
        (197, -0.052),  # Oct 16: pre-Monday wobble
        (198, -0.204),  # Oct 19: Black Monday
        (199, +0.052),  # Oct 20: dead-cat
        (210, -0.038),  # Late Oct aftershock
    ]
    annotations = [
        (197, "Oct 16: Friday wobble before the gap"),
        (198, "Oct 19: BLACK MONDAY (-20.4%)"),
        (199, "Oct 20: partial bounce"),
    ]
    return MarketPath(
        regime_id="black-monday-1987",
        name="1987 Black Monday",
        description=(
            "Calendar-year 1987 with Black Monday (Oct 19) anchored at day 198. "
            "The single -20.4% gap is the stress; the rest of the year is "
            "ordinary. Tests whether a strategy survives a single tail event."
        ),
        flavor="shock",
        annotations=annotations,
        daily_returns=_inject_shocks(base, shocks),
    )


# ----------------------------------------------------------------------------
# Synthetic paths — no specific historical anchor.
# ----------------------------------------------------------------------------


def _bull_1995_99() -> MarketPath:
    """Trending bull with low vol. Stresses mean-reversion strategies.

    De-meaned so the documented +26% secular-bull drift is realized: the raw
    seed=421995 draws averaged ~-0.14 sigma, which compounded the "+26% bull"
    down to roughly -3.5% (a near-flat decline contradicting the label).
    """
    days = 252
    path = _gbm_path(seed=42_1995, days=days, mu=0.26, sigma=0.13, demean=True)
    return MarketPath(
        regime_id="bull-1995-99",
        name="Secular bull (1995-99 stylized)",
        description=(
            "Persistent upward trend at +26% annualized with 13% realized vol. "
            "Stresses strategies that rely on mean reversion or that size "
            "down in trends."
        ),
        flavor="synthetic",
        annotations=[],
        daily_returns=path,
    )


def _sideways_2015() -> MarketPath:
    """Choppy sideways with persistent vol. Brutal for trend-followers."""
    days = 252
    path = _gbm_path(seed=42_2015, days=days, mu=-0.01, sigma=0.18)
    return MarketPath(
        regime_id="sideways-2015",
        name="Choppy sideways (2015 stylized)",
        description=(
            "Near-zero drift with 18% realized vol and frequent direction "
            "changes. Brutal for trend-followers; neutral-to-positive for "
            "mean-reversion."
        ),
        flavor="synthetic",
        annotations=[],
        daily_returns=path,
    )


def _vol_spike() -> MarketPath:
    """Calm-then-spike. Half the year in low vol, then 3x vol jump."""
    days = 252
    half = days // 2
    calm = _gbm_path(seed=42_0001, days=half, mu=0.08, sigma=0.11)
    spike = _gbm_path(seed=42_0002, days=days - half, mu=-0.06, sigma=0.38)
    path = calm + spike
    annotations = [(half, "Vol regime change: 11% → 38% realized vol")]
    return MarketPath(
        regime_id="vol-spike",
        name="Volatility regime shift",
        description=(
            "First half: calm trend, 11% realized vol. At the midpoint, vol "
            "jumps to 38% and stays there. Stresses sizing models that built "
            "up exposure in the calm regime without adapting."
        ),
        flavor="synthetic",
        annotations=annotations,
        daily_returns=path,
    )


# ----------------------------------------------------------------------------
# Registry. Order is the order shown in the UI tab strip.
# ----------------------------------------------------------------------------

_REGISTRY: list = [
    _gfc_2008,
    _covid_2020,
    _black_monday_1987,
    _bull_1995_99,
    _sideways_2015,
    _vol_spike,
]


def list_paths() -> list[MarketPath]:
    """All available regime paths, in display order. Each call regenerates
    deterministically — paths are cheap and there's no benefit to caching."""
    return [factory() for factory in _REGISTRY]


def get_path(regime_id: str) -> MarketPath | None:
    """Look up a single path by id. Returns None for unknown ids."""
    for factory in _REGISTRY:
        path = factory()
        if path.regime_id == regime_id:
            return path
    return None


# ----------------------------------------------------------------------------
# Custom regimes — user-parameterized synthetic paths (Phase 5b).
# ----------------------------------------------------------------------------
#
# A custom regime is an ephemeral what-if: the user supplies an annualized
# drift + vol, a horizon, and optional one-day shocks, and we build a single
# deterministic MarketPath from them — same contract as the curated library.
# Unlike curated regimes these are NOT persisted; the engine route computes the
# simulation on the fly and stores nothing (a public endpoint shouldn't accrete
# arbitrary rows in the shared regimes / stress_reports tables). The parameters
# are therefore bounded *here* so one run stays cheap and stays in the range
# where the simulator's calibration constants still mean something.

# Bounds are clamped, not rejected, so a slider that overshoots never 400s the
# page. CUSTOM_MAX_DAYS matches the longest curated path (two trading years).
CUSTOM_MIN_DAYS = 20
CUSTOM_MAX_DAYS = 504
CUSTOM_MAX_ABS_MU = 1.5  # annualized drift in [-150%, +150%]
CUSTOM_MIN_SIGMA = 0.02
CUSTOM_MAX_SIGMA = 1.50  # annualized vol up to 150% — deep-crisis territory
CUSTOM_MAX_SHOCKS = 12
CUSTOM_MAX_ABS_SHOCK = 0.40  # a single-day injected move can't exceed +/-40%


@dataclass(frozen=True, slots=True)
class CustomRegimeSpec:
    """A validated, canonical custom-regime parameter set.

    Build via `canonical_custom_spec` so every field is clamped into range and
    the derived `regime_id` is stable for identical path-shaping inputs.
    """

    mu: float
    sigma: float
    days: int
    shocks: tuple[tuple[int, float], ...]
    demean: bool
    name: str
    description: str

    @property
    def regime_id(self) -> str:
        return custom_regime_id(self)


def _clamp(value: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, value))


def _default_custom_description(
    mu: float, sigma: float, days: int, shocks: tuple[tuple[int, float], ...]
) -> str:
    base = (
        f"User-defined synthetic regime: {mu * 100:+.0f}% annualized drift, "
        f"{sigma * 100:.0f}% annualized volatility over {days} trading days"
    )
    if shocks:
        base += f", with {len(shocks)} injected shock{'s' if len(shocks) != 1 else ''}"
    return base + "."


def canonical_custom_spec(
    *,
    mu: float,
    sigma: float,
    days: int,
    shocks: list[tuple[int, float]] | None = None,
    demean: bool = True,
    name: str | None = None,
    description: str | None = None,
) -> CustomRegimeSpec:
    """Clamp raw parameters into the supported range and canonicalize them.

    Clamping (rather than rejecting) keeps an over-eager slider from 400-ing the
    page. Shocks are clamped per-field, de-duplicated by day (a later entry for
    the same day wins), capped in count (largest-magnitude kept), and sorted by
    day for a stable id. `demean` defaults True so the realized drift equals the
    intended `mu` (see `_gbm_path`) rather than the seed's Gaussian luck — the
    right default for "give me a regime with +X% drift."
    """
    mu_c = _clamp(float(mu), -CUSTOM_MAX_ABS_MU, CUSTOM_MAX_ABS_MU)
    sigma_c = _clamp(float(sigma), CUSTOM_MIN_SIGMA, CUSTOM_MAX_SIGMA)
    days_c = int(_clamp(float(days), CUSTOM_MIN_DAYS, CUSTOM_MAX_DAYS))

    cleaned: dict[int, float] = {}
    for raw_day, raw_mag in shocks or []:
        d = int(raw_day)
        if 0 <= d < days_c:
            cleaned[d] = _clamp(float(raw_mag), -CUSTOM_MAX_ABS_SHOCK, CUSTOM_MAX_ABS_SHOCK)
    # Keep the largest-magnitude shocks if over the cap, then order by day so
    # the tuple (and thus the id) is stable regardless of input order.
    kept = sorted(cleaned.items(), key=lambda kv: (-abs(kv[1]), kv[0]))[:CUSTOM_MAX_SHOCKS]
    shock_tuple: tuple[tuple[int, float], ...] = tuple(sorted(kept))

    clean_name = (name or "").strip()[:80] or "Custom regime"
    clean_desc = (description or "").strip()[:240] or _default_custom_description(
        mu_c, sigma_c, days_c, shock_tuple
    )

    return CustomRegimeSpec(
        mu=mu_c,
        sigma=sigma_c,
        days=days_c,
        shocks=shock_tuple,
        demean=bool(demean),
        name=clean_name,
        description=clean_desc,
    )


def custom_regime_id(spec: CustomRegimeSpec) -> str:
    """Deterministic id from the path-shaping parameters only.

    name/description are excluded because they don't change the simulation, so
    two specs that produce the same daily-return series share an id — the
    engine's content-keyed reasoning still holds even though we never persist.
    """
    payload = repr(
        (
            round(spec.mu, 6),
            round(spec.sigma, 6),
            spec.days,
            tuple((d, round(m, 6)) for d, m in spec.shocks),
            spec.demean,
        )
    )
    digest = hashlib.sha256(payload.encode()).hexdigest()[:12]
    return f"custom-{digest}"


def build_custom_path(spec: CustomRegimeSpec) -> MarketPath:
    """Materialize a deterministic MarketPath from a custom spec.

    Reuses the same GBM + shock primitives the curated regimes use. The seed is
    derived from the regime_id, so the same spec always yields the same path.
    """
    seed = int(spec.regime_id.removeprefix("custom-"), 16)
    returns = _gbm_path(seed=seed, days=spec.days, mu=spec.mu, sigma=spec.sigma, demean=spec.demean)
    if spec.shocks:
        returns = _inject_shocks(returns, list(spec.shocks))
    annotations = [(d, f"Injected shock: {m * 100:+.1f}%") for d, m in spec.shocks]
    return MarketPath(
        regime_id=spec.regime_id,
        name=spec.name,
        description=spec.description,
        flavor="synthetic",
        annotations=annotations,
        daily_returns=returns,
    )
