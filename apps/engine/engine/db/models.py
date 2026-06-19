"""SQLAlchemy ORM mirror of packages/db/prisma/schema.prisma.

Keep these in sync by hand. The Prisma schema is the source of truth for
migrations; these models are how the Python engine reads and writes the
same tables.

Naming convention: rows are suffixed `Row` (e.g. `TradeRow`) to avoid
colliding with our `Trade` dataclass in `engine.verification.hash_chain`.
That dataclass is the *domain* trade (input to hashing); TradeRow is the
*persisted* trade (DB-shaped).
"""

from __future__ import annotations

import enum
from datetime import datetime
from decimal import Decimal
from typing import Any

from sqlalchemy import (
    Boolean,
    DateTime,
    ForeignKey,
    Integer,
    Numeric,
    String,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import ENUM as PgEnum
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


class Base(DeclarativeBase):
    pass


# ---- Enums ----------------------------------------------------------------
# These names and values MUST match the Prisma enums byte-for-byte. Postgres
# stores them as native enum types created by Prisma migrations.


class UserRole(enum.StrEnum):
    TRADER = "trader"
    INVESTOR = "investor"
    ADMIN = "admin"


class TraderStatus(enum.StrEnum):
    DRAFT = "draft"
    PENDING_VERIFICATION = "pending_verification"
    VERIFIED = "verified"
    PAUSED = "paused"
    REJECTED = "rejected"


class TradeSideDb(enum.StrEnum):
    BUY = "buy"
    SELL = "sell"


class AccreditedStatus(enum.StrEnum):
    UNVERIFIED = "unverified"
    PENDING = "pending"
    VERIFIED = "verified"
    EXPIRED = "expired"
    REJECTED = "rejected"


class AllocationIntentStatus(enum.StrEnum):
    INTEREST = "interest"
    LOI_REQUESTED = "loi_requested"
    LOI_SIGNED = "loi_signed"
    WITHDRAWN = "withdrawn"
    ACTIVE = "active"
    CLOSED = "closed"


class WaitlistPersona(enum.StrEnum):
    TRADER = "trader"
    INVESTOR = "investor"
    BOTH = "both"


class ContactTopic(enum.StrEnum):
    GENERAL = "general"
    PRIVACY = "privacy"
    LEGAL = "legal"
    ACCESSIBILITY = "accessibility"
    REGULATORY = "regulatory"


class PaperAccountKind(enum.StrEnum):
    TRADER = "trader"
    INVESTOR = "investor"


class PaperAccountStatus(enum.StrEnum):
    ACTIVE = "active"
    PAUSED = "paused"
    CLOSED = "closed"


class PaperFillSource(enum.StrEnum):
    MOCK = "mock"
    ALPACA = "alpaca"
    # Legacy/unused, kept so pre-existing demo rows stay valid.
    MASSIVE = "massive"
    PAPER = "paper"


class PaperOrderType(enum.StrEnum):
    MARKET = "market"
    LIMIT = "limit"


class PaperOrderStatus(enum.StrEnum):
    PENDING = "pending"
    FILLED = "filled"
    CANCELED = "canceled"
    REJECTED = "rejected"
    EXPIRED = "expired"


def _pg_enum(py_enum: type[enum.Enum], name: str) -> PgEnum:
    """Helper to bind a Python Enum to a Postgres enum type that Prisma
    has already created. We pass `create_type=False` so SQLAlchemy never
    tries to CREATE TYPE - Prisma owns the schema."""
    return PgEnum(
        py_enum,
        name=name,
        create_type=False,
        values_callable=lambda e: [v.value for v in e],
    )


# ---- Tables ---------------------------------------------------------------


class UserRow(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    clerk_id: Mapped[str] = mapped_column("clerkId", String, unique=True, nullable=False)
    email: Mapped[str] = mapped_column(String, unique=True, nullable=False)
    role: Mapped[UserRole] = mapped_column(_pg_enum(UserRole, "UserRole"), nullable=False)
    password_hash: Mapped[str | None] = mapped_column("passwordHash", String, nullable=True)
    password_set_at: Mapped[datetime | None] = mapped_column(
        "passwordSetAt", DateTime(timezone=True), nullable=True
    )
    email_verified_at: Mapped[datetime | None] = mapped_column(
        "emailVerifiedAt", DateTime(timezone=True), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column("createdAt", DateTime(timezone=True), nullable=False)
    updated_at: Mapped[datetime] = mapped_column("updatedAt", DateTime(timezone=True), nullable=False)


class MagicLinkConsumedRow(Base):
    """Persistent single-use marker for web magic-link tokens.

    The web app stores SHA-256(signature), not the full token. The engine does
    not read this table today, but the mirror stays complete with Prisma.
    """

    __tablename__ = "magic_link_consumed"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    signature_hash: Mapped[str] = mapped_column("signatureHash", String, unique=True, nullable=False)
    consumed_at: Mapped[datetime] = mapped_column(
        "consumedAt", DateTime(timezone=True), nullable=False
    )
    expires_at: Mapped[datetime] = mapped_column(
        "expiresAt", DateTime(timezone=True), nullable=False
    )


class UserSessionRow(Base):
    """Server-side web session records.

    The browser has the session id plus a random secret; the database stores
    only SHA-256(secret). The engine mirrors this table for schema completeness
    but does not participate in web auth.
    """

    __tablename__ = "user_sessions"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    user_id: Mapped[str] = mapped_column(
        "userId", ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    session_secret_hash: Mapped[str] = mapped_column(
        "sessionSecretHash", String, unique=True, nullable=False
    )
    user_agent: Mapped[str | None] = mapped_column("userAgent", String, nullable=True)
    ip_hash: Mapped[str | None] = mapped_column("ipHash", String, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        "createdAt", DateTime(timezone=True), nullable=False
    )
    last_seen_at: Mapped[datetime] = mapped_column(
        "lastSeenAt", DateTime(timezone=True), nullable=False
    )
    expires_at: Mapped[datetime] = mapped_column(
        "expiresAt", DateTime(timezone=True), nullable=False
    )
    revoked_at: Mapped[datetime | None] = mapped_column(
        "revokedAt", DateTime(timezone=True), nullable=True
    )


class TotpCredentialRow(Base):
    """Encrypted TOTP authenticator state for the web app."""

    __tablename__ = "totp_credentials"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    user_id: Mapped[str] = mapped_column(
        "userId", ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    secret_ciphertext: Mapped[str] = mapped_column(
        "secretCiphertext", String, nullable=False
    )
    enabled_at: Mapped[datetime | None] = mapped_column(
        "enabledAt", DateTime(timezone=True), nullable=True
    )
    last_used_counter: Mapped[int | None] = mapped_column(
        "lastUsedCounter", Integer, nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        "createdAt", DateTime(timezone=True), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        "updatedAt", DateTime(timezone=True), nullable=False
    )


class TraderProfileRow(Base):
    __tablename__ = "trader_profiles"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    user_id: Mapped[str] = mapped_column("userId", ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    public_slug: Mapped[str] = mapped_column("publicSlug", String, unique=True, nullable=False)
    display_name: Mapped[str] = mapped_column("displayName", String, nullable=False)
    bio: Mapped[str] = mapped_column(String, nullable=False, default="")
    strategy_description: Mapped[str] = mapped_column("strategyDescription", String, nullable=False, default="")
    alpaca_account_ref: Mapped[str | None] = mapped_column("alpacaAccountRef", String, nullable=True)
    status: Mapped[TraderStatus] = mapped_column(_pg_enum(TraderStatus, "TraderStatus"), nullable=False)
    is_demo_seed: Mapped[bool] = mapped_column("isDemoSeed", Boolean, nullable=False, default=False)
    performance_fee_share: Mapped[Decimal] = mapped_column("performanceFeeShare", Numeric(5, 4), nullable=False)
    adversarial_opt_out: Mapped[bool] = mapped_column(
        "adversarialOptOut", Boolean, nullable=False, default=False
    )
    created_at: Mapped[datetime] = mapped_column("createdAt", DateTime(timezone=True), nullable=False)
    updated_at: Mapped[datetime] = mapped_column("updatedAt", DateTime(timezone=True), nullable=False)

    trades: Mapped[list[TradeRow]] = relationship(back_populates="trader", cascade="all, delete-orphan")
    snapshots: Mapped[list[PerformanceSnapshot]] = relationship(back_populates="trader", cascade="all, delete-orphan")
    anchors: Mapped[list[VerificationAnchorRow]] = relationship(back_populates="trader", cascade="all, delete-orphan")


class TradeRow(Base):
    __tablename__ = "trades"
    __table_args__ = (
        UniqueConstraint("traderId", "chainIndex", name="trades_traderId_chainIndex_key"),
        UniqueConstraint("traderId", "alpacaExecId", name="trades_traderId_alpacaExecId_key"),
    )

    id: Mapped[str] = mapped_column(String, primary_key=True)
    trader_id: Mapped[str] = mapped_column(
        "traderId", ForeignKey("trader_profiles.id", ondelete="CASCADE"), nullable=False
    )
    chain_index: Mapped[int] = mapped_column("chainIndex", Integer, nullable=False)
    hash: Mapped[str] = mapped_column(String, nullable=False)
    prev_hash: Mapped[str] = mapped_column("prevHash", String, nullable=False)

    instrument: Mapped[str] = mapped_column(String, nullable=False)
    side: Mapped[TradeSideDb] = mapped_column(_pg_enum(TradeSideDb, "TradeSide"), nullable=False)
    qty: Mapped[Decimal] = mapped_column(Numeric(20, 8), nullable=False)
    price: Mapped[Decimal] = mapped_column(Numeric(20, 8), nullable=False)
    executed_at: Mapped[datetime] = mapped_column("executedAt", DateTime(timezone=True), nullable=False)
    alpaca_exec_id: Mapped[str | None] = mapped_column("alpacaExecId", String, nullable=True)
    alpaca_account: Mapped[str | None] = mapped_column("alpacaAccount", String, nullable=True)
    recorded_at: Mapped[datetime] = mapped_column("recordedAt", DateTime(timezone=True), nullable=False)

    trader: Mapped[TraderProfileRow] = relationship(back_populates="trades")


class VerificationAnchorRow(Base):
    __tablename__ = "verification_anchors"
    __table_args__ = (
        UniqueConstraint(
            "traderId",
            "tradeRangeStart",
            "tradeRangeEnd",
            name="verification_anchors_unique_range",
        ),
    )

    id: Mapped[str] = mapped_column(String, primary_key=True)
    trader_id: Mapped[str] = mapped_column(
        "traderId", ForeignKey("trader_profiles.id", ondelete="CASCADE"), nullable=False
    )
    root_hash: Mapped[str] = mapped_column("rootHash", String, nullable=False)
    trade_range_start: Mapped[int] = mapped_column("tradeRangeStart", Integer, nullable=False)
    trade_range_end: Mapped[int] = mapped_column("tradeRangeEnd", Integer, nullable=False)
    ots_proof: Mapped[str | None] = mapped_column("otsProof", String, nullable=True)
    anchored_at: Mapped[datetime] = mapped_column("anchoredAt", DateTime(timezone=True), nullable=False)
    confirmed: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    confirmed_at: Mapped[datetime | None] = mapped_column("confirmedAt", DateTime(timezone=True), nullable=True)

    trader: Mapped[TraderProfileRow] = relationship(back_populates="anchors")


class PerformanceSnapshot(Base):
    __tablename__ = "performance_snapshots"
    __table_args__ = (
        UniqueConstraint("traderId", "asOf", name="performance_snapshots_traderId_asOf_key"),
    )

    id: Mapped[str] = mapped_column(String, primary_key=True)
    trader_id: Mapped[str] = mapped_column(
        "traderId", ForeignKey("trader_profiles.id", ondelete="CASCADE"), nullable=False
    )
    as_of: Mapped[datetime] = mapped_column("asOf", DateTime(timezone=True), nullable=False)
    equity: Mapped[Decimal] = mapped_column(Numeric(20, 4), nullable=False)
    sharpe: Mapped[Decimal | None] = mapped_column(Numeric(10, 4), nullable=True)
    sortino: Mapped[Decimal | None] = mapped_column(Numeric(10, 4), nullable=True)
    max_drawdown: Mapped[Decimal | None] = mapped_column("maxDrawdown", Numeric(10, 6), nullable=True)
    total_return: Mapped[Decimal | None] = mapped_column("totalReturn", Numeric(10, 6), nullable=True)
    monthly_return: Mapped[Decimal | None] = mapped_column("monthlyReturn", Numeric(10, 6), nullable=True)
    win_rate: Mapped[Decimal | None] = mapped_column("winRate", Numeric(5, 4), nullable=True)
    trade_count: Mapped[int] = mapped_column("tradeCount", Integer, nullable=False)
    created_at: Mapped[datetime] = mapped_column("createdAt", DateTime(timezone=True), nullable=False)

    trader: Mapped[TraderProfileRow] = relationship(back_populates="snapshots")


class InvestorProfileRow(Base):
    __tablename__ = "investor_profiles"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    user_id: Mapped[str] = mapped_column("userId", ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    display_name: Mapped[str] = mapped_column("displayName", String, nullable=False)
    accredited_status: Mapped[AccreditedStatus] = mapped_column(
        "accreditedStatus", _pg_enum(AccreditedStatus, "AccreditedStatus"), nullable=False
    )
    parallel_markets_id: Mapped[str | None] = mapped_column("parallelMarketsId", String, nullable=True)
    accredited_verified_at: Mapped[datetime | None] = mapped_column(
        "accreditedVerifiedAt", DateTime(timezone=True), nullable=True
    )
    accredited_expires_at: Mapped[datetime | None] = mapped_column(
        "accreditedExpiresAt", DateTime(timezone=True), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column("createdAt", DateTime(timezone=True), nullable=False)
    updated_at: Mapped[datetime] = mapped_column("updatedAt", DateTime(timezone=True), nullable=False)


class AllocationIntent(Base):
    __tablename__ = "allocation_intents"
    __table_args__ = (
        UniqueConstraint("investorId", "traderId", name="allocation_intents_unique"),
    )

    id: Mapped[str] = mapped_column(String, primary_key=True)
    investor_id: Mapped[str] = mapped_column(
        "investorId", ForeignKey("investor_profiles.id", ondelete="CASCADE"), nullable=False
    )
    trader_id: Mapped[str] = mapped_column(
        "traderId", ForeignKey("trader_profiles.id", ondelete="CASCADE"), nullable=False
    )
    amount_usd: Mapped[Decimal] = mapped_column("amountUsd", Numeric(20, 2), nullable=False)
    status: Mapped[AllocationIntentStatus] = mapped_column(
        _pg_enum(AllocationIntentStatus, "AllocationIntentStatus"), nullable=False
    )
    notes: Mapped[str | None] = mapped_column(String, nullable=True)
    created_at: Mapped[datetime] = mapped_column("createdAt", DateTime(timezone=True), nullable=False)
    updated_at: Mapped[datetime] = mapped_column("updatedAt", DateTime(timezone=True), nullable=False)


class LetterOfIntent(Base):
    __tablename__ = "letters_of_intent"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    allocation_intent_id: Mapped[str] = mapped_column(
        "allocationIntentId",
        ForeignKey("allocation_intents.id", ondelete="CASCADE"),
        unique=True,
        nullable=False,
    )
    docusign_envelope_id: Mapped[str | None] = mapped_column("docusignEnvelopeId", String, unique=True, nullable=True)
    signed_at: Mapped[datetime | None] = mapped_column("signedAt", DateTime(timezone=True), nullable=True)
    pdf_url: Mapped[str | None] = mapped_column("pdfUrl", String, nullable=True)
    created_at: Mapped[datetime] = mapped_column("createdAt", DateTime(timezone=True), nullable=False)


class EmailSubscription(Base):
    __tablename__ = "email_subscriptions"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    email: Mapped[str] = mapped_column(String, unique=True, nullable=False)
    persona: Mapped[WaitlistPersona] = mapped_column(_pg_enum(WaitlistPersona, "WaitlistPersona"), nullable=False)
    source: Mapped[str | None] = mapped_column(String, nullable=True)
    created_at: Mapped[datetime] = mapped_column("createdAt", DateTime(timezone=True), nullable=False)


class ContactMessageRow(Base):
    """Append-only inbound messages from the waitlist/contact form.
    Deliberately not a column on email_subscriptions (that table upserts
    on email, which would overwrite a repeat message) and FK-less
    (snapshot semantics, like the admin audit table)."""

    __tablename__ = "contact_messages"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    email: Mapped[str] = mapped_column(String, nullable=False)
    topic: Mapped[ContactTopic] = mapped_column(_pg_enum(ContactTopic, "ContactTopic"), nullable=False)
    message: Mapped[str] = mapped_column(String, nullable=False)
    persona: Mapped[WaitlistPersona | None] = mapped_column(
        _pg_enum(WaitlistPersona, "WaitlistPersona"), nullable=True
    )
    source: Mapped[str | None] = mapped_column(String, nullable=True)
    created_at: Mapped[datetime] = mapped_column("createdAt", DateTime(timezone=True), nullable=False)


class WatchlistItemRow(Base):
    __tablename__ = "watchlist_items"
    __table_args__ = (
        UniqueConstraint("investorId", "traderId", name="watchlist_items_unique"),
    )

    id: Mapped[str] = mapped_column(String, primary_key=True)
    investor_id: Mapped[str] = mapped_column(
        "investorId", ForeignKey("investor_profiles.id", ondelete="CASCADE"), nullable=False
    )
    trader_id: Mapped[str] = mapped_column(
        "traderId", ForeignKey("trader_profiles.id", ondelete="CASCADE"), nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        "createdAt", DateTime(timezone=True), nullable=False
    )


# ---- Stress Lab (Phase 5a) -------------------------------------------------


class StrategyDNARow(Base):
    __tablename__ = "strategy_dnas"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    trader_id: Mapped[str] = mapped_column(
        "traderId",
        ForeignKey("trader_profiles.id", ondelete="CASCADE"),
        unique=True,
        nullable=False,
    )
    chain_root_at_gen: Mapped[str] = mapped_column("chainRootAtGen", String, nullable=False)
    dna_json: Mapped[dict[str, Any]] = mapped_column("dnaJson", JSONB, nullable=False)
    generated_at: Mapped[datetime] = mapped_column(
        "generatedAt", DateTime(timezone=True), nullable=False
    )


class RegimeRow(Base):
    __tablename__ = "regimes"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    name: Mapped[str] = mapped_column(String, nullable=False)
    description: Mapped[str] = mapped_column(String, nullable=False)
    params_json: Mapped[dict[str, Any]] = mapped_column("paramsJson", JSONB, nullable=False)
    curated: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(
        "createdAt", DateTime(timezone=True), nullable=False
    )


class AdminAuditRow(Base):
    """Append-only admin action log. Mirror of `admin_audit` in schema.prisma.

    No FK from `admin_user_id` to `users.id` — audit rows must outlive their
    actor's account. The `admin_email` column is a snapshot at action time,
    not a live join.
    """

    __tablename__ = "admin_audit"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    admin_user_id: Mapped[str] = mapped_column("adminUserId", String, nullable=False)
    admin_email: Mapped[str] = mapped_column("adminEmail", String, nullable=False)
    action: Mapped[str] = mapped_column(String, nullable=False)
    target_id: Mapped[str | None] = mapped_column("targetId", String, nullable=True)
    details: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        "createdAt", DateTime(timezone=True), nullable=False
    )


class StressReportRow(Base):
    __tablename__ = "stress_reports"
    __table_args__ = (
        UniqueConstraint(
            "traderId", "regimeId", "chainRootAtRun", name="stress_reports_unique"
        ),
    )

    id: Mapped[str] = mapped_column(String, primary_key=True)
    trader_id: Mapped[str] = mapped_column(
        "traderId", ForeignKey("trader_profiles.id", ondelete="CASCADE"), nullable=False
    )
    regime_id: Mapped[str] = mapped_column(
        "regimeId", ForeignKey("regimes.id"), nullable=False
    )
    dna_id: Mapped[str] = mapped_column(
        "dnaId", ForeignKey("strategy_dnas.id", ondelete="CASCADE"), nullable=False
    )
    chain_root_at_run: Mapped[str] = mapped_column("chainRootAtRun", String, nullable=False)
    results_json: Mapped[dict[str, Any]] = mapped_column("resultsJson", JSONB, nullable=False)
    path_count: Mapped[int] = mapped_column("pathCount", Integer, nullable=False)
    generated_at: Mapped[datetime] = mapped_column(
        "generatedAt", DateTime(timezone=True), nullable=False
    )


# ---- Paper-trading simulation (Phase 1) -----------------------------------
# PAPER ONLY. A trader desk (kind=trader) places orders; investor mirror
# accounts (kind=investor) receive proportionally-scaled fills. Positions,
# cash, equity, and PnL are derived from the PaperFillRow ledger.


class PaperAccountRow(Base):
    """A simulated paper-trading account. Mirror of `paper_accounts`.

    kind=trader is the trader's own desk; kind=investor is an investor mirror
    whose starting_equity_usd is the paper allocation. The mirror ratio is
    investor.starting_equity_usd / trader.starting_equity_usd.
    """

    __tablename__ = "paper_accounts"
    __table_args__ = (
        UniqueConstraint("userId", "traderId", "kind", name="paper_accounts_unique"),
    )

    id: Mapped[str] = mapped_column(String, primary_key=True)
    user_id: Mapped[str] = mapped_column(
        "userId", ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    trader_id: Mapped[str] = mapped_column(
        "traderId", ForeignKey("trader_profiles.id", ondelete="CASCADE"), nullable=False
    )
    kind: Mapped[PaperAccountKind] = mapped_column(
        _pg_enum(PaperAccountKind, "PaperAccountKind"), nullable=False
    )
    starting_equity_usd: Mapped[Decimal] = mapped_column(
        "startingEquityUsd", Numeric(20, 2), nullable=False
    )
    status: Mapped[PaperAccountStatus] = mapped_column(
        _pg_enum(PaperAccountStatus, "PaperAccountStatus"), nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        "createdAt", DateTime(timezone=True), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        "updatedAt", DateTime(timezone=True), nullable=False
    )

    fills: Mapped[list[PaperFillRow]] = relationship(
        back_populates="account", cascade="all, delete-orphan"
    )
    orders: Mapped[list[PaperOrderRow]] = relationship(
        back_populates="account", cascade="all, delete-orphan"
    )


class PaperFillRow(Base):
    """One simulated fill in a paper account's ledger. Mirror of `paper_fills`.

    Investor mirror fills carry origin_fill_id back to the trader desk fill they
    were scaled from; a trader's own fills have origin_fill_id = None.
    """

    __tablename__ = "paper_fills"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    account_id: Mapped[str] = mapped_column(
        "accountId", ForeignKey("paper_accounts.id", ondelete="CASCADE"), nullable=False
    )
    symbol: Mapped[str] = mapped_column(String, nullable=False)
    side: Mapped[TradeSideDb] = mapped_column(_pg_enum(TradeSideDb, "TradeSide"), nullable=False)
    qty: Mapped[Decimal] = mapped_column(Numeric(20, 8), nullable=False)
    price: Mapped[Decimal] = mapped_column(Numeric(20, 8), nullable=False)
    filled_at: Mapped[datetime] = mapped_column(
        "filledAt", DateTime(timezone=True), nullable=False
    )
    source: Mapped[PaperFillSource] = mapped_column(
        _pg_enum(PaperFillSource, "PaperFillSource"), nullable=False
    )
    origin_fill_id: Mapped[str | None] = mapped_column(
        "originFillId", ForeignKey("paper_fills.id", ondelete="SET NULL"), nullable=True
    )
    realized_pnl_usd: Mapped[Decimal] = mapped_column(
        "realizedPnlUsd", Numeric(20, 2), nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        "createdAt", DateTime(timezone=True), nullable=False
    )

    account: Mapped[PaperAccountRow] = relationship(back_populates="fills")


class PaperOrderRow(Base):
    """A desk order and its lifecycle. Mirror of `paper_orders`.

    Only trader desks place orders. The engine reads pending limit orders here
    (the sweep), and the web persists status transitions; positions/cash/PnL
    derive from PaperFillRow, not from this table.
    """

    __tablename__ = "paper_orders"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    account_id: Mapped[str] = mapped_column(
        "accountId", ForeignKey("paper_accounts.id", ondelete="CASCADE"), nullable=False
    )
    symbol: Mapped[str] = mapped_column(String, nullable=False)
    side: Mapped[TradeSideDb] = mapped_column(_pg_enum(TradeSideDb, "TradeSide"), nullable=False)
    type: Mapped[PaperOrderType] = mapped_column(
        _pg_enum(PaperOrderType, "PaperOrderType"), nullable=False
    )
    qty: Mapped[Decimal] = mapped_column(Numeric(20, 8), nullable=False)
    limit_price: Mapped[Decimal | None] = mapped_column(
        "limitPrice", Numeric(20, 8), nullable=True
    )
    status: Mapped[PaperOrderStatus] = mapped_column(
        _pg_enum(PaperOrderStatus, "PaperOrderStatus"), nullable=False
    )
    price_source: Mapped[PaperFillSource] = mapped_column(
        "priceSource", _pg_enum(PaperFillSource, "PaperFillSource"), nullable=False
    )
    filled_price: Mapped[Decimal | None] = mapped_column(
        "filledPrice", Numeric(20, 8), nullable=True
    )
    filled_qty: Mapped[Decimal | None] = mapped_column(
        "filledQty", Numeric(20, 8), nullable=True
    )
    filled_at: Mapped[datetime | None] = mapped_column(
        "filledAt", DateTime(timezone=True), nullable=True
    )
    canceled_at: Mapped[datetime | None] = mapped_column(
        "canceledAt", DateTime(timezone=True), nullable=True
    )
    reject_reason: Mapped[str | None] = mapped_column("rejectReason", String, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        "createdAt", DateTime(timezone=True), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        "updatedAt", DateTime(timezone=True), nullable=False
    )

    account: Mapped[PaperAccountRow] = relationship(back_populates="orders")
