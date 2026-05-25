"""SQLAlchemy access to the shared Postgres DB.

Prisma owns the schema (packages/db/prisma/schema.prisma). These models
must stay in sync with that schema by hand. The session helpers here are
the only DB entrypoint for the rest of the engine.
"""

from .models import (
    AccreditedStatus,
    AllocationIntent,
    AllocationIntentStatus,
    Base,
    EmailSubscription,
    InvestorProfileRow,
    LetterOfIntent,
    PerformanceSnapshot,
    TradeRow,
    TraderProfileRow,
    TraderStatus,
    TradeSideDb,
    UserRole,
    UserRow,
    VerificationAnchorRow,
    WaitlistPersona,
)
from .session import engine, get_session

__all__ = [
    "AccreditedStatus",
    "AllocationIntent",
    "AllocationIntentStatus",
    "Base",
    "EmailSubscription",
    "InvestorProfileRow",
    "LetterOfIntent",
    "PerformanceSnapshot",
    "TradeRow",
    "TradeSideDb",
    "TraderProfileRow",
    "TraderStatus",
    "UserRole",
    "UserRow",
    "VerificationAnchorRow",
    "WaitlistPersona",
    "engine",
    "get_session",
]
