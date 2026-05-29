"""Tests for the high-watermark performance-fee projection.

The properties we care about (these are the product's literal promise):
- No profit → no fee; net == gross.
- A single up-leg → fee = fee_share * profit; net return = (1-share) * gross.
- Recovering toward a prior peak is FEE-FREE ("never pay twice for the same
  gain"): once charged for reaching a high, equity below that high is never
  charged again.
- Only the increment *above* the prior high-watermark is charged on a new high.
- fee_share at the 0 and 1 boundaries behaves sanely.
- Validation rejects out-of-range inputs.
"""

from __future__ import annotations

from decimal import Decimal

import pytest

from engine.mirror.fees import high_watermark_fee


def test_no_profit_no_fee() -> None:
    # Flat then down — never exceeds starting equity, so no fee ever.
    r = high_watermark_fee(
        [Decimal("100000"), Decimal("99000"), Decimal("100000")],
        fee_share=Decimal("0.20"),
        starting_equity=Decimal("100000"),
    )
    assert r.total_fee == Decimal("0")
    assert r.net_ending_equity == Decimal("100000")
    assert r.net_return == Decimal("0")
    assert all(p.net_equity == p.gross_equity for p in r.points)


def test_single_up_leg_charges_share_of_profit() -> None:
    r = high_watermark_fee(
        [Decimal("110000")],
        fee_share=Decimal("0.20"),
        starting_equity=Decimal("100000"),
    )
    # Profit 10,000; fee 20% = 2,000; net ending 108,000.
    assert r.total_fee == Decimal("2000.00")
    assert r.net_ending_equity == Decimal("108000.00")
    assert r.gross_return == Decimal("0.1")
    # Net return = (108000-100000)/100000 = 0.08 = (1 - 0.20) * gross.
    assert r.net_return == Decimal("0.08")
    assert r.effective_fee_rate == Decimal("0.2")


def test_recovery_to_prior_peak_is_fee_free() -> None:
    # Up to 110k (fee on 10k), down to 95k (no fee), back up to 108k.
    # 108k is still BELOW the 110k high-watermark, so NO additional fee.
    r = high_watermark_fee(
        [Decimal("110000"), Decimal("95000"), Decimal("108000")],
        fee_share=Decimal("0.20"),
        starting_equity=Decimal("100000"),
    )
    assert r.total_fee == Decimal("2000.00")  # only the original 20% of 10k
    # HWM held at 110k across the dip and partial recovery.
    assert r.points[1].high_watermark == Decimal("110000")
    assert r.points[2].high_watermark == Decimal("110000")
    # Net at the end = 108k gross - 2k fee already taken.
    assert r.points[2].net_equity == Decimal("106000.00")


def test_new_high_charges_only_the_increment_above_hwm() -> None:
    # 110k (fee on 10k) -> 95k -> 108k (no fee) -> 115k.
    # New high 115k: charge 20% of (115k - 110k) = 1,000 more. Total 3,000.
    r = high_watermark_fee(
        [Decimal("110000"), Decimal("95000"), Decimal("108000"), Decimal("115000")],
        fee_share=Decimal("0.20"),
        starting_equity=Decimal("100000"),
    )
    assert r.total_fee == Decimal("3000.00")
    assert r.points[-1].high_watermark == Decimal("115000")
    assert r.net_ending_equity == Decimal("112000.00")


def test_monotonic_climb_equals_flat_share_of_total_profit() -> None:
    # With no give-backs, high-watermark accrual collapses to share * profit.
    r = high_watermark_fee(
        [Decimal("105000"), Decimal("112000"), Decimal("130000")],
        fee_share=Decimal("0.25"),
        starting_equity=Decimal("100000"),
    )
    assert r.total_fee == Decimal("7500.00")  # 25% of 30k total profit
    assert r.effective_fee_rate == Decimal("0.25")


def test_fee_share_zero_and_one_boundaries() -> None:
    curve = [Decimal("120000")]
    assert high_watermark_fee(curve, Decimal("0"), Decimal("100000")).total_fee == Decimal("0")
    # Full take: the entire 20k profit above principal is the fee.
    assert high_watermark_fee(curve, Decimal("1"), Decimal("100000")).total_fee == Decimal("20000")


def test_empty_curve_is_a_noop() -> None:
    r = high_watermark_fee([], Decimal("0.20"), Decimal("50000"))
    assert r.total_fee == Decimal("0")
    assert r.net_ending_equity == Decimal("50000")
    assert r.points == []


def test_validation() -> None:
    with pytest.raises(ValueError):
        high_watermark_fee([Decimal("1")], Decimal("-0.1"), Decimal("100000"))
    with pytest.raises(ValueError):
        high_watermark_fee([Decimal("1")], Decimal("1.5"), Decimal("100000"))
    with pytest.raises(ValueError):
        high_watermark_fee([Decimal("1")], Decimal("0.2"), Decimal("0"))
