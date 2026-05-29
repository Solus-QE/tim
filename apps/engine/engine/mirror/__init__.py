"""Trade mirroring simulation.

Given a trader's historical (verified) trades and an investor's allocation
amount, project what the investor's account would have done if it had
mirrored those trades proportionally.

This is the heart of the platform's value prop. The math here is simple
by design — anyone reviewing the code should be able to verify it by eye —
and stays the same logic that will run live post-license, the only
difference being that live execution submits real orders instead of
projecting hypothetical ones.
"""

from .fees import FeePoint, PerformanceFeeResult, high_watermark_fee
from .replay import (
    MirrorPoint,
    MirrorReplay,
    MirrorTrade,
    replay_for_investor,
)

__all__ = [
    "FeePoint",
    "MirrorPoint",
    "MirrorReplay",
    "MirrorTrade",
    "PerformanceFeeResult",
    "high_watermark_fee",
    "replay_for_investor",
]
