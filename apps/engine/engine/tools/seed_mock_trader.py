"""Seed demo trader profiles with realistic hash-chained track records.

Why this exists: the trader profile page and marketplace are our most-shown
surfaces. They need real-looking content. We seed N synthetic traders, each
with a distinct strategy profile, all marked `is_demo_seed=True` so the UI
renders a prominent "DEMO" banner. We never present fake performance as real.

Idempotent: re-running with --rebuild regenerates each trader's trades from
a fixed RNG seed. The chain root is therefore stable across runs (after we
fix the canonical_repr).

Usage:
    pnpm seed:trader                  # seed all personas if not yet present
    uv run python -m engine.tools.seed_mock_trader --rebuild         # wipe and re-seed
    uv run python -m engine.tools.seed_mock_trader --only quantflow  # one persona
"""

from __future__ import annotations

import argparse
import random
import sys
import uuid
from dataclasses import dataclass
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


@dataclass(frozen=True)
class Persona:
    slug: str
    display_name: str
    bio: str
    strategy_description: str
    rng_seed: int
    target_trade_count: int
    universe: tuple[str, ...]
    win_rate: float
    avg_win_pct: float
    avg_loss_pct: float
    win_vol_pct: float
    loss_vol_pct: float
    open_position_bias: float  # 0..1; probability of opening vs closing on each step
    position_sizes: tuple[int, ...]
    performance_fee_share: Decimal


PERSONAS: tuple[Persona, ...] = (
    Persona(
        slug="demo-quantflow",
        display_name="QuantFlow",
        bio=(
            "Long-only swing trading strategy on liquid US large-caps. "
            "Holding period 3-15 days. Risk-managed via per-position stops at -3%."
        ),
        strategy_description=(
            "Multi-factor momentum + mean-reversion blend on the SPY/QQQ component "
            "universe. Entries via 20-day breakout filtered by 200-day trend. Exits "
            "on either a -3% trailing stop or a 10-day VWAP cross. Position sizing "
            "via equal-risk, capped at 20% notional per name."
        ),
        rng_seed=42,
        target_trade_count=240,
        universe=("AAPL", "MSFT", "NVDA", "GOOGL", "META", "AMZN", "TSLA", "AMD", "SPY", "QQQ"),
        # Vol tuning: outcomes spread wider so the daily-returns Sharpe lands
        # in the credible 0.8-1.5 range for a discretionary-style strategy.
        win_rate=0.54,
        avg_win_pct=0.032,
        avg_loss_pct=-0.022,
        win_vol_pct=0.030,
        loss_vol_pct=0.020,
        open_position_bias=0.55,
        position_sizes=(10, 20, 25, 50, 100),
        performance_fee_share=Decimal("0.2000"),
    ),
    Persona(
        slug="demo-volterra",
        display_name="Volterra Capital",
        bio=(
            "Mean-reversion strategy on US index ETFs. Short holding periods (1-3 days), "
            "small per-trade edge, high turnover. Targets steady risk-adjusted returns."
        ),
        strategy_description=(
            "Statistical mean-reversion on SPY, QQQ, IWM, and select sector ETFs. "
            "Entries on z-score extremes (|z| > 1.8 vs 5-day VWAP), exits on "
            "z-score crossing zero or on a 3-day time stop. Sharpe-focused; "
            "absolute return is secondary."
        ),
        rng_seed=101,
        target_trade_count=380,
        universe=("SPY", "QQQ", "IWM", "DIA", "XLF", "XLE", "XLK", "XLV"),
        # High turnover MR: smaller per-trade outcomes but more of them.
        # Target Sharpe ~1.8-2.2.
        win_rate=0.60,
        avg_win_pct=0.012,
        avg_loss_pct=-0.009,
        win_vol_pct=0.012,
        loss_vol_pct=0.010,
        open_position_bias=0.52,
        position_sizes=(50, 100, 150, 200),
        performance_fee_share=Decimal("0.2000"),
    ),
    Persona(
        slug="demo-apex",
        display_name="Apex Momentum",
        bio=(
            "Concentrated trend-following in growth and AI-adjacent names. Larger drawdowns "
            "accepted in exchange for asymmetric upside. Not for risk-averse capital."
        ),
        strategy_description=(
            "Long-only trend strategy on NVDA, AMD, META, MSFT, GOOGL, TSLA, AVGO. "
            "Entries on multi-week breakouts confirmed by relative strength rank in the top "
            "decile of NDX. Exits on 15% trailing stop. Avg position is 25% of book; up to "
            "three positions held simultaneously."
        ),
        rng_seed=2027,
        target_trade_count=80,
        universe=("NVDA", "AMD", "META", "MSFT", "GOOGL", "TSLA", "AVGO"),
        # Long-tail momentum: lower win rate, big winners, painful losers,
        # high vol. Target Sharpe ~0.7-1.1.
        win_rate=0.42,
        avg_win_pct=0.140,
        avg_loss_pct=-0.060,
        win_vol_pct=0.080,
        loss_vol_pct=0.035,
        open_position_bias=0.50,
        position_sizes=(25, 50, 75),
        performance_fee_share=Decimal("0.2500"),
    ),
    Persona(
        slug="demo-tortoise",
        display_name="Tortoise Strategies",
        bio=(
            "Low-volatility income strategy across dividend-paying large-caps. "
            "Designed to produce equity-like returns with bond-like drawdowns."
        ),
        strategy_description=(
            "Rotational long-only allocation across a basket of low-beta dividend "
            "aristocrats and defensive sectors. Monthly rebalance based on a "
            "minimum-variance optimizer with a 12-month lookback. Hard cap on "
            "single-name exposure at 8%."
        ),
        rng_seed=911,
        target_trade_count=120,
        universe=("JNJ", "PG", "KO", "PEP", "WMT", "MCD", "MMM", "VZ", "T", "XLP", "XLU"),
        # Defensive: tighter outcomes, still some dispersion. Target ~1.5-2.0.
        win_rate=0.62,
        avg_win_pct=0.018,
        avg_loss_pct=-0.013,
        win_vol_pct=0.014,
        loss_vol_pct=0.010,
        open_position_bias=0.55,
        position_sizes=(50, 100, 150),
        performance_fee_share=Decimal("0.1500"),
    ),
    Persona(
        slug="demo-vega-edge",
        display_name="Vega Edge",
        bio=(
            "Volatility-aware overlay on large-cap equities. Re-sizes exposure dynamically "
            "to a target portfolio vol. Smoothed beta with right-skewed return distribution."
        ),
        strategy_description=(
            "Long-only equity exposure on a tech-heavy mega-cap basket, dynamically sized "
            "to a target realized portfolio volatility of 12% annualized. De-risks into "
            "regime changes (vol-of-vol spikes) and re-risks gradually. Aims for a steady "
            "1.5 Sharpe with controlled left tail."
        ),
        rng_seed=314,
        target_trade_count=170,
        universe=("AAPL", "MSFT", "NVDA", "META", "GOOGL", "AMZN", "AVGO", "ORCL"),
        # Smoothed beta. Right-skewed, controlled left tail. Target ~1.4-1.8.
        win_rate=0.56,
        avg_win_pct=0.030,
        avg_loss_pct=-0.022,
        win_vol_pct=0.025,
        loss_vol_pct=0.018,
        open_position_bias=0.55,
        position_sizes=(20, 30, 50, 75),
        performance_fee_share=Decimal("0.2000"),
    ),
)

# Base prices roughly in spring 2026 ballpark. Arbitrary for the demo, not market data.
_BASE_PRICES: dict[str, Decimal] = {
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
    "IWM": Decimal("220.00"),
    "DIA": Decimal("420.00"),
    "XLF": Decimal("45.00"),
    "XLE": Decimal("92.00"),
    "XLK": Decimal("235.00"),
    "XLV": Decimal("145.00"),
    "XLP": Decimal("80.00"),
    "XLU": Decimal("72.00"),
    "JNJ": Decimal("160.00"),
    "PG": Decimal("172.00"),
    "KO": Decimal("70.00"),
    "PEP": Decimal("175.00"),
    "WMT": Decimal("88.00"),
    "MCD": Decimal("295.00"),
    "MMM": Decimal("130.00"),
    "VZ": Decimal("42.00"),
    "T": Decimal("23.00"),
    "AVGO": Decimal("1700.00"),
    "ORCL": Decimal("180.00"),
}


def generate_trades(persona: Persona) -> list[Trade]:
    """Generate a plausible 12-month track record matching the persona's profile."""
    rng = random.Random(persona.rng_seed)
    count = persona.target_trade_count

    end = datetime(2026, 5, 15, 20, 0, 0, tzinfo=UTC)
    start = end - timedelta(days=365)

    trades: list[Trade] = []
    open_positions: dict[str, tuple[Decimal, datetime, Decimal]] = {}
    minutes_per_trade = (end - start).total_seconds() / 60 / (count * 1.05)
    cursor = start

    while len(trades) < count and cursor < end:
        cursor = cursor + timedelta(
            minutes=int(rng.uniform(minutes_per_trade * 0.5, minutes_per_trade * 1.5))
        )

        if not open_positions or rng.random() < persona.open_position_bias:
            symbol = rng.choice(persona.universe)
            if symbol in open_positions:
                continue
            qty = Decimal(rng.choice(persona.position_sizes))
            drift = Decimal(str(1 + rng.uniform(-0.05, 0.05)))
            price = (_BASE_PRICES[symbol] * drift).quantize(Decimal("0.01"))
            trades.append(
                Trade(
                    instrument=symbol,
                    side=TradeSide.BUY,
                    qty=qty,
                    price=price,
                    executed_at=cursor,
                    alpaca_exec_id=None,
                    alpaca_account=None,
                )
            )
            open_positions[symbol] = (qty, cursor, price)
        else:
            symbol = rng.choice(list(open_positions.keys()))
            qty, _entry_at, entry_price = open_positions.pop(symbol)
            if rng.random() < persona.win_rate:
                pct = Decimal(str(rng.gauss(persona.avg_win_pct, persona.win_vol_pct)))
            else:
                pct = Decimal(str(rng.gauss(persona.avg_loss_pct, persona.loss_vol_pct)))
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
                    alpaca_exec_id=None,
                    alpaca_account=None,
                )
            )

    return trades


def _trade_side_to_db(side: TradeSide) -> TradeSideDb:
    return TradeSideDb.BUY if side == TradeSide.BUY else TradeSideDb.SELL


def seed_persona(persona: Persona, rebuild: bool) -> tuple[str, int, Decimal]:
    """Seed (or re-seed) a single persona. Returns (root_hash, trade_count, total_return)."""
    trades = generate_trades(persona)
    chain = build_chain(trades, prev_root=GENESIS_HASH)
    metrics = compute_metrics(trades)
    now = datetime.now(UTC)

    user_email = f"{persona.slug}@tim.local"
    clerk_id = f"demo_clerk_id_{persona.slug.replace('-', '_')}"

    with get_session() as session:
        user = session.scalar(select(UserRow).where(UserRow.clerk_id == clerk_id))
        if user is None:
            user = UserRow(
                id=f"usr_{uuid.uuid4().hex[:24]}",
                clerk_id=clerk_id,
                email=user_email,
                role=UserRole.TRADER,
                created_at=now,
                updated_at=now,
            )
            session.add(user)
            session.flush()

        trader = session.scalar(
            select(TraderProfileRow).where(TraderProfileRow.public_slug == persona.slug)
        )
        if trader is None:
            trader = TraderProfileRow(
                id=f"trd_{uuid.uuid4().hex[:24]}",
                user_id=user.id,
                public_slug=persona.slug,
                display_name=f"{persona.display_name} (Demo)",
                bio=persona.bio,
                strategy_description=(
                    persona.strategy_description
                    + "\n\nThis is seeded demo data used for product demos. The hash chain "
                    "is real - you can verify it - but the trades are synthetic. "
                    "No money was managed."
                ),
                alpaca_account_ref=None,
                status=TraderStatus.VERIFIED,
                is_demo_seed=True,
                performance_fee_share=persona.performance_fee_share,
                created_at=now,
                updated_at=now,
            )
            session.add(trader)
            session.flush()
        elif rebuild:
            session.execute(delete(TradeRow).where(TradeRow.trader_id == trader.id))
            session.execute(
                delete(PerformanceSnapshot).where(PerformanceSnapshot.trader_id == trader.id)
            )
            session.execute(
                delete(VerificationAnchorRow).where(VerificationAnchorRow.trader_id == trader.id)
            )
            # Refresh persona-dependent fields too in case we updated them in code.
            trader.display_name = f"{persona.display_name} (Demo)"
            trader.bio = persona.bio
            trader.strategy_description = (
                persona.strategy_description
                + "\n\nThis is seeded demo data used for product demos. The hash chain "
                "is real - you can verify it - but the trades are synthetic. "
                "No money was managed."
            )
            trader.performance_fee_share = persona.performance_fee_share
            trader.updated_at = now
            session.flush()

        existing = session.scalar(
            select(TradeRow.id).where(TradeRow.trader_id == trader.id).limit(1)
        )
        if existing is None:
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
                        alpaca_exec_id=None,
                        alpaca_account=None,
                        recorded_at=now,
                    )
                )
            session.add(
                PerformanceSnapshot(
                    id=f"snp_{uuid.uuid4().hex[:24]}",
                    trader_id=trader.id,
                    as_of=now,
                    equity=metrics.ending_equity.quantize(Decimal("0.0001")),
                    sharpe=metrics.sharpe.quantize(Decimal("0.0001")) if metrics.sharpe else None,
                    sortino=metrics.sortino.quantize(Decimal("0.0001"))
                    if metrics.sortino
                    else None,
                    max_drawdown=metrics.max_drawdown.quantize(Decimal("0.000001")),
                    total_return=metrics.total_return.quantize(Decimal("0.000001")),
                    monthly_return=(
                        metrics.monthly_return.quantize(Decimal("0.000001"))
                        if metrics.monthly_return
                        else None
                    ),
                    win_rate=metrics.win_rate.quantize(Decimal("0.0001"))
                    if metrics.win_rate
                    else None,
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

    return chain.root, len(trades), metrics.total_return


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Seed demo traders.")
    parser.add_argument(
        "--rebuild",
        action="store_true",
        help="Drop existing demo trades/snapshots/anchors and regenerate.",
    )
    parser.add_argument(
        "--only",
        type=str,
        default=None,
        help="Seed only the persona with this slug (e.g. demo-quantflow).",
    )
    args = parser.parse_args(argv)

    targets = PERSONAS
    if args.only:
        targets = tuple(p for p in PERSONAS if p.slug == args.only)
        if not targets:
            print(f"No persona with slug '{args.only}'. Known: {[p.slug for p in PERSONAS]}")
            return 2

    print(f"Seeding {len(targets)} demo trader(s):")
    for persona in targets:
        root, n, ret = seed_persona(persona, rebuild=args.rebuild)
        print(
            f"  {persona.slug:20s}  trades={n:4d}  "
            f"return={float(ret) * 100:+7.2f}%  root={root[:12]}..."
        )
    print("Done.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
