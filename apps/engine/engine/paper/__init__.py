"""Paper-trading simulation (Phase 1).

PAPER ONLY - no real money. Pure, deterministic compute for filling a trader's
paper order and scaling it into every active investor mirror account. The route
layer (engine/routes/paper.py) reads the ledger and persists nothing; the web
BFF owns the writes.
"""

from engine.paper.equity import EquityPoint, build_equity_curve, pick_timeframe
from engine.paper.matching import (
    InsufficientFundsError,
    LiquidityError,
    MarketClosedError,
    apply_slippage,
    check_liquidity,
    derive_cash,
    limit_triggered,
)
from engine.paper.sim import (
    DEFAULT_DESK_EQUITY,
    OversellError,
    PaperFillResult,
    PaperOrderResult,
    compute_order,
    held_qty,
    mark_price,
)

__all__ = [
    "DEFAULT_DESK_EQUITY",
    "EquityPoint",
    "InsufficientFundsError",
    "LiquidityError",
    "MarketClosedError",
    "OversellError",
    "PaperFillResult",
    "PaperOrderResult",
    "apply_slippage",
    "build_equity_curve",
    "check_liquidity",
    "compute_order",
    "derive_cash",
    "held_qty",
    "limit_triggered",
    "mark_price",
    "pick_timeframe",
]
