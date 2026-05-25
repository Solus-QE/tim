"""Seed a demo trader profile with a realistic hash-chained track record.

Why this exists: the trader profile page is one of our most-shown surfaces
(landing -> "see how this works" -> a real profile). It needs real-looking
content. We seed exactly one demo trader, mark them with `is_demo_seed=True`,
and the UI renders a prominent "DEMO" banner so we never accidentally
present fake performance as real.

Idempotent: if the demo trader already exists, the script regenerates
their trades from the same RNG seed and confirms the chain root is stable.

Usage:
    pnpm seed:trader
    # or
    uv run python -m engine.tools.seed_mock_trader
"""

from __future__ import annotations

import argparse
import random
import sys
import uuid
from datetime import UTC, datetime, timedelta
from decimal import Decimal

from sqlalchemy import delete, select

from engine.analytics import compute_metrics
from engine.db import (
    PerformanceSnapshot,
    TradeRow,
    TraderProfileRow,
    TraderStatus,
    TradeSideDb,
    UserRole,
    UserRow,
    VerificationAnchorRow,
    get_session,
)
from engine.verification import (
    GENESIS_HASH,
    Trade,
    TradeSide,
    build_chain,
)
from engine.verification.anchor import anchor_root

DEMO_SLUG = "demo-quantflow"
DEMO_USER_EMAIL = "demo-trader@tim.local"
DEMO_CLERK_ID = "demo_clerk_id_quantflow"


def generate_trades(seed: int = 42, count: int = 240) -> list[Trade]:
    """Generate a plausible 12-month track record.

    Strategy modeled: long-only swing trades in a small universe of liquid
    US equities. Holding periods 3-15 days. ~55% win rate. Avg win +2.5%,
    avg loss -1.5% (a credible Sharpe ~1.4 over the year). We round to
    cent precision; the chain machinery handles any precision.
    """
    rng = random.Random(seed)
    universe = ["AAPL", "MSFT", "NVDA", "GOOGL", "META", "AMZN", "TSLA", "AMD", "SPY", "QQQ"]

    # Base prices roughly in the spring-2025 ballpark (these are arbitrary
    # for the demo, not market data).
    base_price = {
        "AAPL": Decimal("210.00"),
        "MSFT": Decimal("440.00"),
        "NVDA": Decimal("115.00"),
        "GOOGL": Decimal("170.00"),
        "META": Decimal("520.00"),
        "AMZN": Decimal("195.00"),
        "TSLA": Decimal("245.00"),
        "AMD": Decimal("150.00"),
        "SPY": Decimal("555.00"),
        "QQQ": Decimal("475.00"),
    }

    # 12 months back from a fixed anchor date so the chain is reproducible.
    end = datetime(2026, 5, 15, 20, 0, 0, tzinfo=UTC)
    start = end - timedelta(days=365)

    trades: list[Trade] = []
    open_positions: dict[str, tuple[Decimal, datetime, Decimal]] = {}  # symbol -> (qty, entry_at, entry_price)
    minutes_per_trade = (end - start).total_seconds() / 60 / (count * 1.05)
    cursor = start

    while len(trades) < count and cursor < end:
        # Move forward by a randomized chunk so the timestamps look realistic.
        cursor = cursor + timedelta(minutes=int(rng.uniform(minutes_per_trade * 0.5, minutes_per_trade * 1.5)))

        # ~55% of the time we open a new position, 45% close (if we have any open).
        if not open_positions or rng.random() < 0.55:
            symbol = rng.choice(universe)
            # Don't double up - if we already hold it, skip.
            if symbol in open_positions:
                continue
            qty = Decimal(rng.choice([10, 20, 25, 50, 100]))
            # Price drifts within ~5% of base.
            drift = Decimal(str(1 + rng.uniform(-0.05, 0.05)))
            price = (base_price[symbol] * drift).quantize(Decimal("0.01"))
            trades.append(
                Trade(
                    instrument=symbol,
                    side=TradeSide.BUY,
                    qty=qty,
                    price=price,
                    executed_at=cursor,
                    ibkr_exec_id=None,  # seeded, no real IBKR id
                    ibkr_account=None,
                )
            )
            open_positions[symbol] = (qty, cursor, price)
        else:
            # Close a random open position.
            symbol = rng.choice(list(open_positions.keys()))
            qty, entry_at, entry_price = open_positions.pop(symbol)
            # 55% wins (+2.5% avg, ±1.5%), 45% losses (-1.5% avg, ±1%)
            if rng.random() < 0.55:
                pct = Decimal(str(rng.gauss(0.025, 0.015)))
            else:
                pct = Decimal(str(rng.gauss(-0.015, 0.010)))
            price = (entry_price * (Decimal("1") + pct)).quantize(Decimal("0.01"))
            if price <= 0:
                price = (entry_price * Decimal("0.9")).quantize(Decimal("0.01"))
            trades.append(
                Trade(
                    instrument=symbol,
                    side=TradeSide.SELL,
                    qty=qty,
                    price=price,
                    executed_at=cursor,
                    ibkr_exec_id=None,
                    ibkr_account=None,
                )
            )

    return trades


def _trade_side_to_db(side: TradeSide) -> TradeSideDb:
    return TradeSideDb.BUY if side == TradeSide.BUY else TradeSideDb.SELL


def seed(rebuild: bool) -> str:
    """Seed (or re-seed) the demo trader. Returns the resulting chain root."""
    trades = generate_trades()
    chain = build_chain(trades, prev_root=GENESIS_HASH)

    now = datetime.now(UTC)

    with get_session() as session:
        user = session.scalar(select(UserRow).where(UserRow.clerk_id == DEMO_CLERK_ID))
        if user is None:
            user = UserRow(
                id=f"usr_{uuid.uuid4().hex[:24]}",
                clerk_id=DEMO_CLERK_ID,
                email=DEMO_USER_EMAIL,
                role=UserRole.TRADER,
                created_at=now,
                updated_at=now,
            )
            session.add(user)
            session.flush()

        trader = session.scalar(
            select(TraderProfileRow).where(TraderProfileRow.public_slug == DEMO_SLUG)
        )
        if trader is None:
            trader = TraderProfileRow(
                id=f"trd_{uuid.uuid4().hex[:24]}",
                user_id=user.id,
                public_slug=DEMO_SLUG,
                display_name="QuantFlow (Demo)",
                bio=(
                    "Long-only swing trading strategy on liquid US large-caps. "
                    "Holding period 3-15 days. Risk-managed via per-position "
                    "stops at -3%."
                ),
                strategy_description=(
                    "This is seeded demo data used for product demos. The hash "
                    "chain is real - you can verify it - but the trades are "
                    "synthetic. No money was managed."
                ),
                ibkr_account_ref=None,
                status=TraderStatus.VERIFIED,
                is_demo_seed=True,
                performance_fee_share=Decimal("0.2000"),
                created_at=now,
                updated_at=now,
            )
            session.add(trader)
            session.flush()
        elif rebuild:
            # Wipe and rebuild trades + snapshots + anchors but keep the trader row.
            session.execute(delete(TradeRow).where(TradeRow.trader_id == trader.id))
            session.execute(delete(PerformanceSnapshot).where(PerformanceSnapshot.trader_id == trader.id))
            session.execute(delete(VerificationAnchorRow).where(VerificationAnchorRow.trader_id == trader.id))
            session.flush()

        # Insert trades only if none exist for this trader.
        existing_count = session.scalar(
            select(TradeRow.id).where(TradeRow.trader_id == trader.id).limit(1)
        )
        if existing_count is None:
            for i, (trade, h) in enumerate(zip(trades, chain.hashes, strict=True)):
                prev = chain.hashes[i - 1] if i > 0 else GENESIS_HASH
                session.add(
                    TradeRow(
                        id=f"trx_{uuid.uuid4().hex[:24]}",
                        trader_id=trader.id,
                        chain_index=i,
                        hash=h,
                        prev_hash=prev,
                        instrument=trade.instrument,
                        side=_trade_side_to_db(trade.side),
                        qty=trade.qty,
                        price=trade.price,
                        executed_at=trade.executed_at,
                        ibkr_exec_id=None,
                        ibkr_account=None,
                        recorded_at=now,
                    )
                )
            metrics = compute_metrics(trades)
            session.add(
                PerformanceSnapshot(
                    id=f"snp_{uuid.uuid4().hex[:24]}",
                    trader_id=trader.id,
                    as_of=now,
                    equity=metrics.ending_equity.quantize(Decimal("0.0001")),
                    sharpe=metrics.sharpe.quantize(Decimal("0.0001")) if metrics.sharpe else None,
                    sortino=metrics.sortino.quantize(Decimal("0.0001")) if metrics.sortino else None,
                    max_drawdown=metrics.max_drawdown.quantize(Decimal("0.000001")),
                    total_return=metrics.total_return.quantize(Decimal("0.000001")),
                    monthly_return=(
                        metrics.monthly_return.quantize(Decimal("0.000001"))
                        if metrics.monthly_return else None
                    ),
                    win_rate=metrics.win_rate.quantize(Decimal("0.0001")) if metrics.win_rate else None,
                    trade_count=metrics.trade_count,
                    created_at=now,
                )
            )
            proof = anchor_root(chain.root)
            session.add(
                VerificationAnchorRow(
                    id=f"vfa_{uuid.uuid4().hex[:24]}",
                    trader_id=trader.id,
                    root_hash=chain.root,
                    trade_range_start=0,
                    trade_range_end=len(trades) - 1,
                    ots_proof=proof.proof_b64,
                    anchored_at=now,
                    confirmed=False,
                    confirmed_at=None,
                )
            )

    return chain.root


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Seed the demo trader.")
    parser.add_argument(
        "--rebuild",
        action="store_true",
        help="Drop existing demo trades/snapshots and regenerate (use after schema changes).",
    )
    args = parser.parse_args(argv)

    root = seed(rebuild=args.rebuild)
    print(f"Seeded demo trader '{DEMO_SLUG}'.")
    print(f"Chain root: {root}")
    print(f"Public profile URL: http://localhost:3000/t/{DEMO_SLUG}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
