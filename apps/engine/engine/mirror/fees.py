"""High-watermark performance fee — simulated, display-only.

No money moves. This projects the performance fee an investor *would* owe if
they mirrored a trader, on a per-investor high-watermark basis. It is a view
over the mirrored equity curve (see `replay.py`); it never touches the chain
and never executes anything.

The promise the product makes (see the landing/LOI copy) is:
"high-watermark basis — you never pay twice for the same gain." This module
is that promise made literal.

Model — continuous gross high-watermark accrual:
  - The high-watermark (HWM) starts at the investor's starting equity
    (their allocation). Fees apply only to profit *above principal*.
  - Whenever gross equity sets a new high above the HWM, we accrue
    `fee_share * (new_high - HWM)` and ratchet the HWM up to that high.
  - On flat or down steps no fee accrues and the HWM holds — so a given gain
    is charged exactly once, and climbing back toward a prior peak is
    fee-free.
  - `net_equity = gross_equity - cumulative_fee`.

Simplification (documented, like the rest of the engine's Phase-0/3 math):
real funds *crystallize* fees at intervals (quarterly / annually / at
redemption) rather than continuously. Continuous accrual is the most
conservative choice (it never understates the fee) and it makes the
high-watermark ratchet visible on any history length. When live performance-
fee collection is built post-license, crystallization cadence becomes a real
(money-moving) concern; here it is display only.
"""

from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal


@dataclass(frozen=True, slots=True)
class FeePoint:
    """Fee accrual at one step, aligned 1:1 to a mirror equity-curve point."""

    gross_equity: Decimal
    high_watermark: Decimal
    cumulative_fee: Decimal
    net_equity: Decimal


@dataclass(frozen=True, slots=True)
class PerformanceFeeResult:
    fee_share: Decimal
    starting_equity: Decimal
    gross_ending_equity: Decimal
    net_ending_equity: Decimal
    gross_return: Decimal
    net_return: Decimal
    total_fee: Decimal
    # Total fee as a fraction of terminal gross profit. Zero when the run
    # ends at or below starting equity (no terminal profit to take a cut of).
    effective_fee_rate: Decimal
    points: list[FeePoint]


def high_watermark_fee(
    gross_curve: list[Decimal],
    fee_share: Decimal,
    starting_equity: Decimal,
) -> PerformanceFeeResult:
    """Accrue a high-watermark performance fee along a gross equity curve.

    `gross_curve` is the investor's gross (pre-fee) equity at each step, e.g.
    `[p.investor_equity for p in replay.curve]`. It need not include a t0
    point — the HWM is seeded from `starting_equity` regardless. Deterministic;
    all `Decimal`.
    """
    if fee_share < 0 or fee_share > 1:
        raise ValueError(f"fee_share must be in [0, 1], got {fee_share}")
    if starting_equity <= 0:
        raise ValueError("starting_equity must be positive")

    hwm = starting_equity
    cum_fee = Decimal("0")
    points: list[FeePoint] = []

    for gross in gross_curve:
        if gross > hwm:
            cum_fee += fee_share * (gross - hwm)
            hwm = gross
        points.append(
            FeePoint(
                gross_equity=gross,
                high_watermark=hwm,
                cumulative_fee=cum_fee,
                net_equity=gross - cum_fee,
            )
        )

    gross_ending = gross_curve[-1] if gross_curve else starting_equity
    net_ending = gross_ending - cum_fee
    gross_return = (gross_ending - starting_equity) / starting_equity
    net_return = (net_ending - starting_equity) / starting_equity
    gross_profit = gross_ending - starting_equity
    effective = cum_fee / gross_profit if gross_profit > 0 else Decimal("0")

    return PerformanceFeeResult(
        fee_share=fee_share,
        starting_equity=starting_equity,
        gross_ending_equity=gross_ending,
        net_ending_equity=net_ending,
        gross_return=gross_return,
        net_return=net_return,
        total_fee=cum_fee,
        effective_fee_rate=effective,
        points=points,
    )
