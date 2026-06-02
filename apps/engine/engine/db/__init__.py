"""SQLAlchemy access to the shared Postgres DB.

Prisma owns the schema (packages/db/prisma/schema.prisma). These models
must stay in sync with that schema by hand. The session helpers here are
the only DB entrypoint for the rest of the engine.
"""

from .models import (
    AccreditedStatus,
    AdminAuditRow,
    AllocationIntent,
    AllocationIntentStatus,
    Base,
    EmailSubscription,
    InvestorProfileRow,
    LetterOfIntent,
    PaperAccountKind,
    PaperAccountRow,
    PaperAccountStatus,
    PaperFillRow,
    PaperFillSource,
    PerformanceSnapshot,
    RegimeRow,
    StrategyDNARow,
    StressReportRow,
    TradeRow,
    TraderProfileRow,
    TraderStatus,
    TradeSideDb,
    UserRole,
    UserRow,
    VerificationAnchorRow,
    WaitlistPersona,
    WatchlistItemRow,
)
from .session import engine, get_session

__all__ = [
    "AccreditedStatus",
    "AdminAuditRow",
    "AllocationIntent",
    "AllocationIntentStatus",
    "Base",
    "EmailSubscription",
    "InvestorProfileRow",
    "LetterOfIntent",
    "PaperAccountKind",
    "PaperAccountRow",
    "PaperAccountStatus",
    "PaperFillRow",
    "PaperFillSource",
    "PerformanceSnapshot",
    "RegimeRow",
    "StrategyDNARow",
    "StressReportRow",
    "TradeRow",
    "TradeSideDb",
    "TraderProfileRow",
    "TraderStatus",
    "UserRole",
    "UserRow",
    "VerificationAnchorRow",
    "WaitlistPersona",
    "WatchlistItemRow",
    "engine",
    "get_session",
]
