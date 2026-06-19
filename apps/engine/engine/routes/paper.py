"""Paper-trading endpoints. PAPER ONLY - no real money moves.

A trader places **market** or **limit** orders on their own desk; each order is
priced from a real market-data quote (Alpaca Market Data, or the deterministic
mock) and, on fill, scaled into every active investor mirror account by the same
proportional rule as ``engine/mirror/replay.py`` (``investor = desk x ratio``).

- ``POST /paper/order`` - submit a market order (fills now at quote + slippage) or
  a limit order (returns ``pending``; the sweep fills it later). The route reads
  the ledger + active mirrors, computes the new fills (pure, deterministic), and
  returns them for the web BFF to persist. The engine never writes paper rows.
- ``POST /paper/sweep`` - check resting limit orders against live quotes and
  return fill/skip/reject decisions for the BFF to persist.
- ``POST /paper/quotes`` - live snapshots used to mark desk + mirror positions at
  the current price (real-time unrealized PnL).

Market data is read-only: no broker order is placed anywhere. All three routes
require the engine shared secret (server-to-server; the web BFF is the only
caller). The web owns DB writes (architecture.md).
"""

from __future__ import annotations

import logging
import re
from collections.abc import Callable
from datetime import UTC, datetime, timedelta
from decimal import Decimal, InvalidOperation
from typing import Annotated, Literal, TypeVar

from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select

from engine.config import get_settings
from engine.db import (
    PaperAccountKind,
    PaperAccountRow,
    PaperAccountStatus,
    PaperFillRow,
    PaperOrderRow,
    PaperOrderStatus,
    PaperOrderType,
    TraderProfileRow,
    get_session,
)
from engine.marketdata import (
    MarketDataConnectError,
    MarketDataUnavailable,
    MarketSnapshot,
    UnknownSymbolError,
    get_market_data_client,
)
from engine.paper import (
    InsufficientFundsError,
    LiquidityError,
    OversellError,
    PaperFillResult,
    apply_slippage,
    build_equity_curve,
    check_liquidity,
    compute_order,
    derive_cash,
    held_qty,
    limit_triggered,
    pick_timeframe,
)
from engine.routes._auth import require_engine_secret
from engine.routes._validate import validate_trader_slug
from engine.verification import TradeSide

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/paper", tags=["paper"])

_SYMBOL_RE = re.compile(r"^[A-Z][A-Z0-9.]{0,11}$")
# Cap a single paper order. Generous (fake money) but bounded so a bad input
# can't blow up Decimal math or the derived equity curves.
_MAX_ORDER_QTY = Decimal("10000000")
# Bounds so a sweep / quote call can't fan out unboundedly.
_MAX_SWEEP_ORDERS = 200
_MAX_QUOTE_SYMBOLS = 50

T = TypeVar("T")


def _source_literal() -> Literal["mock", "alpaca"]:
    """The configured price source, normalized for the response + fill provenance."""
    source = (get_settings().paper_price_source or "mock").lower().strip()
    return "alpaca" if source == "alpaca" else "mock"


def _market_data(fn: Callable[[], T]) -> T:
    """Run a market-data client call, mapping its errors to the HTTP codes the BFF
    expects: 503 (source misconfigured / key missing), 502 (transport)."""
    try:
        return fn()
    except MarketDataUnavailable as e:
        raise HTTPException(status_code=503, detail=str(e)) from e
    except UnknownSymbolError as e:
        # API responded fine, the ticker just doesn't exist -> client error, not
        # an outage. Surface a clear 400 so the order form can reject it.
        raise HTTPException(status_code=400, detail=str(e)) from e
    except MarketDataConnectError as e:
        # The detail can embed the upstream host; log server-side, return generic.
        logger.warning("market-data call failed: %s", e)
        raise HTTPException(status_code=502, detail="market data unavailable") from e


def _coerce_decimal(v: object) -> Decimal:
    if isinstance(v, Decimal):
        return v
    if isinstance(v, (int, float, str)):
        try:
            return Decimal(str(v))
        except InvalidOperation as e:
            raise ValueError(f"invalid decimal: {v!r}") from e
    raise ValueError(f"unsupported decimal type: {type(v).__name__}")


# ---------------------------------------------------------------------------
# Schemas
# ---------------------------------------------------------------------------


class PaperOrderRequest(BaseModel):
    trader_slug: str = Field(min_length=1, max_length=80)
    symbol: str = Field(min_length=1, max_length=12)
    side: TradeSide
    type: Literal["market", "limit"] = "market"
    qty: Decimal
    limit_price: Decimal | None = None

    @field_validator("qty", mode="before")
    @classmethod
    def _coerce_qty(cls, v: object) -> Decimal:
        return _coerce_decimal(v)

    @field_validator("limit_price", mode="before")
    @classmethod
    def _coerce_limit(cls, v: object) -> Decimal | None:
        return None if v is None else _coerce_decimal(v)


class PaperFillOut(BaseModel):
    account_id: str
    symbol: str
    side: TradeSide
    qty: Decimal
    price: Decimal
    realized_pnl_usd: Decimal


class PaperOrderResponse(BaseModel):
    trader_slug: str
    symbol: str
    side: TradeSide
    type: Literal["market", "limit"]
    # market -> "filled"; limit -> "pending".
    status: Literal["filled", "pending"]
    # Where the fill price came from. Never a broker order - in-engine sim.
    source: Literal["mock", "alpaca"]
    # Present on a market fill; null for an accepted (pending) limit.
    fill_price: Decimal | None = None
    trader_fill: PaperFillOut | None = None
    mirror_fills: list[PaperFillOut] = Field(default_factory=list)
    mirror_count: int = 0


class PaperSweepRequest(BaseModel):
    # Optional desk filter; omitted means sweep every desk's pending limits.
    trader_slug: str | None = None
    max_orders: int = Field(default=_MAX_SWEEP_ORDERS, ge=1, le=_MAX_SWEEP_ORDERS)


class PaperSweepDecision(BaseModel):
    order_id: str
    account_id: str
    trader_slug: str
    symbol: str
    side: TradeSide
    action: Literal["fill", "skip", "reject"]
    reason: str | None = None
    fill_price: Decimal | None = None
    trader_fill: PaperFillOut | None = None
    mirror_fills: list[PaperFillOut] = Field(default_factory=list)


class PaperSweepResponse(BaseModel):
    source: Literal["mock", "alpaca"]
    market_open: bool
    decisions: list[PaperSweepDecision]


class PaperQuotesRequest(BaseModel):
    symbols: list[str] = Field(min_length=1, max_length=_MAX_QUOTE_SYMBOLS)


class PaperQuote(BaseModel):
    symbol: str
    price: Decimal
    day_volume: Decimal
    prev_close: Decimal | None = None


class PaperQuotesResponse(BaseModel):
    source: Literal["mock", "alpaca"]
    market_open: bool
    quotes: dict[str, PaperQuote]


def _to_out(fill: PaperFillResult) -> PaperFillOut:
    return PaperFillOut(
        account_id=fill.account_id,
        symbol=fill.symbol,
        side=TradeSide(fill.side),
        qty=fill.qty,
        price=fill.price,
        realized_pnl_usd=fill.realized_pnl_usd,
    )


def _quote_to_out(snap: MarketSnapshot) -> PaperQuote:
    return PaperQuote(
        symbol=snap.symbol,
        price=snap.price,
        day_volume=snap.day_volume,
        prev_close=snap.prev_close,
    )


# ---------------------------------------------------------------------------
# Shared reads
# ---------------------------------------------------------------------------


def _read_desk_context(
    session, trader_slug: str
) -> tuple[str, Decimal, list[tuple[str, str, Decimal, Decimal]], list[tuple[str, Decimal]]]:
    """Return (desk_id, desk_starting_equity, desk_fills, active_mirrors) for a
    trader's desk, raising HTTPException(404/409) if the trader or desk is absent."""
    trader = session.scalar(
        select(TraderProfileRow).where(TraderProfileRow.public_slug == trader_slug)
    )
    if trader is None:
        raise HTTPException(status_code=404, detail="trader not found")

    desk = session.scalar(
        select(PaperAccountRow).where(
            (PaperAccountRow.trader_id == trader.id)
            & (PaperAccountRow.kind == PaperAccountKind.TRADER)
        )
    )
    if desk is None:
        raise HTTPException(status_code=409, detail="this trader has no paper desk yet")

    fill_rows = (
        session.scalars(
            select(PaperFillRow)
            .where(PaperFillRow.account_id == desk.id)
            .order_by(PaperFillRow.filled_at.asc(), PaperFillRow.created_at.asc())
        )
        .all()
    )
    desk_fills = [(r.symbol, r.side.value, r.qty, r.price) for r in fill_rows]

    mirror_rows = (
        session.scalars(
            select(PaperAccountRow).where(
                (PaperAccountRow.trader_id == trader.id)
                & (PaperAccountRow.kind == PaperAccountKind.INVESTOR)
                & (PaperAccountRow.status == PaperAccountStatus.ACTIVE)
            )
        )
        .all()
    )
    mirrors = [(m.id, m.starting_equity_usd) for m in mirror_rows]
    return desk.id, desk.starting_equity_usd, desk_fills, mirrors


# ---------------------------------------------------------------------------
# POST /paper/order
# ---------------------------------------------------------------------------


@router.post("/order", response_model=PaperOrderResponse)
def place_paper_order(
    body: PaperOrderRequest,
    authorization: Annotated[str | None, Header()] = None,
) -> PaperOrderResponse:
    """Submit a desk market or limit order. Market fills now at quote + slippage;
    limit returns ``pending`` for the BFF to persist (the sweep fills it later)."""
    require_engine_secret(authorization)

    validate_trader_slug(body.trader_slug)
    symbol = body.symbol.strip().upper()
    if not _SYMBOL_RE.match(symbol):
        raise HTTPException(status_code=400, detail="invalid symbol")
    if body.qty <= 0:
        raise HTTPException(status_code=400, detail="qty must be positive")
    if body.qty > _MAX_ORDER_QTY:
        raise HTTPException(status_code=400, detail="qty exceeds the paper order cap")
    if body.type == "limit" and (body.limit_price is None or body.limit_price <= 0):
        raise HTTPException(status_code=400, detail="limit orders require a positive limit_price")

    source = _source_literal()

    with get_session() as session:
        desk_id, desk_start, desk_fills, mirrors = _read_desk_context(
            session, body.trader_slug
        )

    client = get_market_data_client()
    snapshot = _market_data(lambda: client.get_snapshot(symbol))

    # Liquidity guardrail applies to both order types (you can't *place* an order
    # that would absorb an unrealistic share of real volume).
    try:
        check_liquidity(body.qty, snapshot.day_volume)
    except LiquidityError as e:
        raise HTTPException(status_code=409, detail=str(e)) from e

    if body.type == "limit":
        # Limits may rest while the market is closed. Pre-check oversell for sells
        # so we never accept a sell-limit the desk can't possibly cover; the sweep
        # re-checks at fill time too.
        if body.side == TradeSide.SELL:
            held = held_qty(desk_fills, symbol)
            if body.qty > held:
                raise HTTPException(
                    status_code=409, detail=str(OversellError(symbol, body.qty, held))
                )
        return PaperOrderResponse(
            trader_slug=body.trader_slug,
            symbol=symbol,
            side=body.side,
            type="limit",
            status="pending",
            source=source,
        )

    # --- market order: fill now ---
    market_open = _market_data(lambda: client.market_status().is_open)
    if not market_open:
        raise HTTPException(
            status_code=409,
            detail="the US market is closed - market orders fill during market hours. "
            "Place a limit order to rest until it opens.",
        )

    fill_price = apply_slippage(
        snapshot.price, body.side.value, symbol=symbol, qty=body.qty
    )
    if body.side == TradeSide.BUY:
        cash = derive_cash(desk_start, desk_fills)
        if body.qty * fill_price > cash:
            raise HTTPException(
                status_code=409,
                detail=str(InsufficientFundsError(body.qty * fill_price, cash)),
            )

    try:
        result = compute_order(
            symbol=symbol,
            side=body.side.value,
            qty=body.qty,
            desk_account_id=desk_id,
            desk_starting_equity=desk_start,
            desk_fills=desk_fills,
            mirrors=mirrors,
            fill_price=fill_price,
        )
    except OversellError as e:
        raise HTTPException(status_code=409, detail=str(e)) from e

    return PaperOrderResponse(
        trader_slug=body.trader_slug,
        symbol=symbol,
        side=body.side,
        type="market",
        status="filled",
        source=source,
        fill_price=result.fill_price,
        trader_fill=_to_out(result.trader_fill),
        mirror_fills=[_to_out(f) for f in result.mirror_fills],
        mirror_count=len(result.mirror_fills),
    )


# ---------------------------------------------------------------------------
# POST /paper/sweep
# ---------------------------------------------------------------------------


@router.post("/sweep", response_model=PaperSweepResponse)
def sweep_paper_limits(
    body: PaperSweepRequest,
    authorization: Annotated[str | None, Header()] = None,
) -> PaperSweepResponse:
    """Check resting limit orders against live quotes and return fill/skip/reject
    decisions. The BFF persists each decision (mark filled + insert fills, or mark
    rejected). Per desk, triggered orders are applied in submission order against a
    threaded in-memory ledger, so multiple fills in one sweep stay consistent."""
    require_engine_secret(authorization)

    source = _source_literal()

    # Read pending limit orders + their desk (+ trader slug), bounded.
    with get_session() as session:
        stmt = (
            select(PaperOrderRow, PaperAccountRow, TraderProfileRow)
            .join(PaperAccountRow, PaperOrderRow.account_id == PaperAccountRow.id)
            .join(TraderProfileRow, PaperAccountRow.trader_id == TraderProfileRow.id)
            .where(
                (PaperOrderRow.status == PaperOrderStatus.PENDING)
                & (PaperOrderRow.type == PaperOrderType.LIMIT)
                & (PaperAccountRow.kind == PaperAccountKind.TRADER)
            )
            .order_by(PaperOrderRow.account_id.asc(), PaperOrderRow.created_at.asc())
            .limit(body.max_orders)
        )
        if body.trader_slug is not None:
            validate_trader_slug(body.trader_slug)
            stmt = stmt.where(TraderProfileRow.public_slug == body.trader_slug)

        rows = session.execute(stmt).all()

        # Snapshot the desk context (starting equity + ledger + active mirrors) for
        # each distinct desk while the session is open.
        desk_ids = {acc.id for _o, acc, _t in rows}
        desk_ctx: dict[str, tuple[str, Decimal, list, list]] = {}
        for _o, acc, trader in rows:
            if acc.id in desk_ctx:
                continue
            desk_ctx[acc.id] = _read_desk_context(session, trader.public_slug)

        # Capture plain tuples before the session closes (ORM attrs expire on exit).
        pending = [
            (o.id, acc.id, trader.public_slug, o.symbol, o.side.value, o.qty, o.limit_price)
            for o, acc, trader in rows
        ]

    if not pending:
        return PaperSweepResponse(source=source, market_open=True, decisions=[])

    client = get_market_data_client()
    market_open = _market_data(lambda: client.market_status().is_open)

    decisions: list[PaperSweepDecision] = []

    # Limits only fill during market hours. If closed, everything skips (stays
    # pending for the next sweep).
    if not market_open:
        for order_id, acc_id, slug, symbol, side, _qty, _lp in pending:
            decisions.append(
                PaperSweepDecision(
                    order_id=order_id,
                    account_id=acc_id,
                    trader_slug=slug,
                    symbol=symbol,
                    side=TradeSide(side),
                    action="skip",
                    reason="market closed",
                )
            )
        return PaperSweepResponse(source=source, market_open=False, decisions=decisions)

    distinct_symbols = sorted({p[3] for p in pending})
    snapshots = _market_data(lambda: client.get_snapshots(distinct_symbols))

    # Threaded per-desk ledger so fills within this sweep see prior fills.
    desk_fills_live: dict[str, list[tuple[str, str, Decimal, Decimal]]] = {
        acc_id: list(ctx[2]) for acc_id, ctx in desk_ctx.items()
    }

    for order_id, acc_id, slug, symbol, side, qty, limit_price in pending:
        snap = snapshots.get(symbol)
        ctx = desk_ctx.get(acc_id)
        if snap is None or ctx is None:
            decisions.append(
                PaperSweepDecision(
                    order_id=order_id, account_id=acc_id, trader_slug=slug,
                    symbol=symbol, side=TradeSide(side), action="skip",
                    reason="no quote",
                )
            )
            continue

        if limit_price is None or not limit_triggered(side, limit_price, snap.price):
            decisions.append(
                PaperSweepDecision(
                    order_id=order_id, account_id=acc_id, trader_slug=slug,
                    symbol=symbol, side=TradeSide(side), action="skip",
                    reason="not triggered",
                )
            )
            continue

        desk_id, desk_start, _orig_fills, mirrors = ctx
        live_fills = desk_fills_live[acc_id]
        fill_price = limit_price  # limits fill at the limit, no slippage

        try:
            if side == "sell":
                held = held_qty(live_fills, symbol)
                if qty > held:
                    raise OversellError(symbol, qty, held)
            else:
                cash = derive_cash(desk_start, live_fills)
                if qty * fill_price > cash:
                    raise InsufficientFundsError(qty * fill_price, cash)
            result = compute_order(
                symbol=symbol,
                side=side,
                qty=qty,
                desk_account_id=desk_id,
                desk_starting_equity=desk_start,
                desk_fills=live_fills,
                mirrors=mirrors,
                fill_price=fill_price,
            )
        except (OversellError, InsufficientFundsError) as e:
            decisions.append(
                PaperSweepDecision(
                    order_id=order_id, account_id=acc_id, trader_slug=slug,
                    symbol=symbol, side=TradeSide(side), action="reject",
                    reason=str(e),
                )
            )
            continue

        # Thread the fill into the desk's in-memory ledger for subsequent orders.
        live_fills.append((symbol, side, qty, fill_price))
        decisions.append(
            PaperSweepDecision(
                order_id=order_id, account_id=acc_id, trader_slug=slug,
                symbol=symbol, side=TradeSide(side), action="fill",
                fill_price=result.fill_price,
                trader_fill=_to_out(result.trader_fill),
                mirror_fills=[_to_out(f) for f in result.mirror_fills],
            )
        )

    return PaperSweepResponse(source=source, market_open=True, decisions=decisions)


# ---------------------------------------------------------------------------
# POST /paper/quotes
# ---------------------------------------------------------------------------


@router.post("/quotes", response_model=PaperQuotesResponse)
def paper_quotes(
    body: PaperQuotesRequest,
    authorization: Annotated[str | None, Header()] = None,
) -> PaperQuotesResponse:
    """Live snapshots for marking desk + mirror positions at the current price.

    Secret-guarded (server-to-server): the web BFF marks positions for the
    dashboards; we don't expose paid market data on a public route."""
    require_engine_secret(authorization)

    symbols: list[str] = []
    for raw in body.symbols:
        sym = raw.strip().upper()
        if sym and _SYMBOL_RE.match(sym) and sym not in symbols:
            symbols.append(sym)
    if not symbols:
        raise HTTPException(status_code=400, detail="no valid symbols")

    source = _source_literal()
    client = get_market_data_client()
    snaps = _market_data(lambda: client.get_snapshots(symbols))
    market_open = _market_data(lambda: client.market_status().is_open)

    return PaperQuotesResponse(
        source=source,
        market_open=market_open,
        quotes={sym: _quote_to_out(snap) for sym, snap in snaps.items()},
    )


# ---------------------------------------------------------------------------
# POST /paper/equity-curve
# ---------------------------------------------------------------------------

# Cap the fills a single curve request can carry (a desk has far fewer; this just
# bounds a pathological payload) and the distinct symbols we fetch bars for.
_MAX_CURVE_FILLS = 100_000
_MAX_CURVE_SYMBOLS = 200


class EquityCurveFill(BaseModel):
    symbol: str = Field(min_length=1, max_length=12)
    side: TradeSide
    qty: Decimal
    price: Decimal
    filled_at: datetime

    @field_validator("qty", "price", mode="before")
    @classmethod
    def _coerce(cls, v: object) -> Decimal:
        return _coerce_decimal(v)


class PaperEquityCurveRequest(BaseModel):
    starting_equity: Decimal
    fills: list[EquityCurveFill] = Field(default_factory=list, max_length=_MAX_CURVE_FILLS)

    @field_validator("starting_equity", mode="before")
    @classmethod
    def _coerce_eq(cls, v: object) -> Decimal:
        return _coerce_decimal(v)


class EquityCurvePoint(BaseModel):
    at: datetime
    equity: float  # display-only


class PaperEquityCurveResponse(BaseModel):
    source: Literal["mock", "alpaca"]
    points: list[EquityCurvePoint]


@router.post("/equity-curve", response_model=PaperEquityCurveResponse)
def paper_equity_curve(
    body: PaperEquityCurveRequest,
    authorization: Annotated[str | None, Header()] = None,
) -> PaperEquityCurveResponse:
    """Build a dynamic, evenly-spaced equity curve for one paper account.

    Given the account's fill ledger + starting equity, fetch historical bars for
    its symbols (one batched, cached call) over an adaptive timeframe and mark the
    portfolio at each bar, so the curve moves with the market and is evenly spaced
    in time. Secret-guarded. PAPER ONLY."""
    require_engine_secret(authorization)
    source = _source_literal()
    if not body.fills:
        return PaperEquityCurveResponse(source=source, points=[])

    symbols: list[str] = []
    fills: list[tuple[str, str, Decimal, Decimal, datetime]] = []
    for f in body.fills:
        sym = f.symbol.strip().upper()
        if not _SYMBOL_RE.match(sym) or f.qty <= 0 or f.price <= 0:
            continue
        at = f.filled_at if f.filled_at.tzinfo else f.filled_at.replace(tzinfo=UTC)
        fills.append((sym, f.side.value, f.qty, f.price, at))
        if sym not in symbols:
            symbols.append(sym)
    if not symbols or not fills:
        return PaperEquityCurveResponse(source=source, points=[])
    symbols = symbols[:_MAX_CURVE_SYMBOLS]

    first = min(f[4] for f in fills)
    now = datetime.now(UTC)
    span_s = (now - first).total_seconds()
    if span_s <= 0:
        span_s = 3600.0
    timeframe = pick_timeframe(span_s)
    start = first - timedelta(minutes=5)  # a small lead-in before the first fill

    client = get_market_data_client()
    bars = _market_data(lambda: client.get_bars(symbols, timeframe, start, now))

    curve = build_equity_curve(body.starting_equity, fills, bars)
    return PaperEquityCurveResponse(
        source=source,
        points=[EquityCurvePoint(at=p.at, equity=float(p.equity)) for p in curve],
    )
