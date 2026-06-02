"""Paper-trading simulation (Phase 1).

PAPER ONLY - no real money. Pure, deterministic compute for filling a trader's
paper order and scaling it into every active investor mirror account. The route
layer (engine/routes/paper.py) reads the ledger and persists nothing; the web
BFF owns the writes.
"""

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
    "OversellError",
    "PaperFillResult",
    "PaperOrderResult",
    "compute_order",
    "held_qty",
    "mark_price",
]
