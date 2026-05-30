"""Tamper-evident hash chain over a trader's executed trades.

Design notes:

- Trades are ordered by (executed_at, alpaca_exec_id). Alpaca fill IDs are
  globally unique but we sort by executed_at first so the ordering
  reflects market reality, not API reporting order.
- The chain is *append-only*. Once a trade is hashed and the chain root
  is published (anchored), inserting, removing, or modifying any prior
  trade changes every subsequent hash. A verifier comparing the published
  root against a freshly rebuilt chain will see a mismatch.
- We hash a *canonical* byte representation, not JSON: JSON has whitespace,
  key ordering, and float-formatting ambiguity. We use length-prefixed
  fixed-order fields so two implementations (Python, TS, anything else)
  produce identical bytes for the same trade.
- Decimal quantities and prices are serialized as their exact string
  representations (no binary float). This avoids the 0.1+0.2 = 0.30000004
  class of bug and lets us hash quantities that came from Alpaca's decimal
  feed without loss.

The same canonical_repr() is the contract any future verifier (TS in the
browser, Rust in a CLI, etc.) must implement byte-for-byte.
"""

from __future__ import annotations

import enum
import hashlib
from dataclasses import dataclass
from datetime import UTC, datetime
from decimal import Decimal

# Genesis prev_hash for the first trade in a chain. 64 hex zeros.
GENESIS_HASH = "0" * 64

# Field separator within canonical_repr. A NUL byte cannot appear in any of
# our string fields, so it's a safe delimiter.
_SEP = b"\x00"

# Canonical version tag prefix. Bumping this would intentionally invalidate
# old chains and force re-anchoring. Treat it as load-bearing.
_VERSION_TAG = b"tim/v1"


class TradeSide(str, enum.Enum):
    BUY = "buy"
    SELL = "sell"


@dataclass(frozen=True, slots=True)
class Trade:
    """A single executed trade as seen by the engine.

    Mirrors the `trades` table in `packages/db/prisma/schema.prisma`. The
    `chain_index` and `hash` columns are *computed* from this struct plus
    the prior hash; we don't pass them in.
    """

    instrument: str
    side: TradeSide
    qty: Decimal
    price: Decimal
    executed_at: datetime
    alpaca_exec_id: str | None
    alpaca_account: str | None

    def __post_init__(self) -> None:
        if not self.instrument:
            raise ValueError("Trade.instrument must be non-empty")
        if self.qty <= 0:
            raise ValueError(f"Trade.qty must be positive, got {self.qty}")
        if self.price <= 0:
            raise ValueError(f"Trade.price must be positive, got {self.price}")
        if self.executed_at.tzinfo is None:
            raise ValueError("Trade.executed_at must be timezone-aware")
        # Strings that contain our separator would let an attacker forge
        # equivalent canonical bytes from a different trade.
        for name, value in (
            ("instrument", self.instrument),
            ("alpaca_exec_id", self.alpaca_exec_id),
            ("alpaca_account", self.alpaca_account),
        ):
            if value is not None and "\x00" in value:
                raise ValueError(f"Trade.{name} may not contain NUL bytes")


def _decimal_bytes(d: Decimal) -> bytes:
    """Canonical decimal serialization: value-based, no scientific notation.

    The hash represents the *value* of a decimal, not the precision of its
    representation. `Decimal("25")`, `Decimal("25.00")`, and
    `Decimal("25.00000000")` all hash identically. This matters because
    Postgres `Numeric(20, 8)` always returns values padded to 8 decimal
    places: if we hashed `Decimal("25")` at write time and `Decimal("25.00000000")`
    at verify time, we'd get a spurious chain mismatch.

    Format: "<integer-part>" or "<integer-part>.<fractional-part-no-trailing-zeros>".
    Never scientific notation.
    """
    s = format(d, "f")
    if "." in s:
        s = s.rstrip("0").rstrip(".")
    if not s or s == "-":
        s = "0"
    return s.encode("ascii")


def _timestamp_bytes(dt: datetime) -> bytes:
    """ISO-8601 in UTC, microsecond precision, always 'Z'-suffixed.

    We convert to UTC if needed so two callers in different timezones
    produce identical bytes for the same instant.
    """
    utc = dt.astimezone(UTC)
    return utc.strftime("%Y-%m-%dT%H:%M:%S.%fZ").encode("ascii")


def canonical_repr(trade: Trade) -> bytes:
    """Deterministic byte representation of a Trade.

    Fields, in fixed order: version, instrument, side, qty, price,
    executed_at, alpaca_exec_id, alpaca_account. None values become the empty
    string. Fields are joined with a NUL separator and the whole blob is
    length-prefixed so it cannot be confused with anything else.
    """
    fields = (
        _VERSION_TAG,
        trade.instrument.encode("utf-8"),
        trade.side.value.encode("ascii"),
        _decimal_bytes(trade.qty),
        _decimal_bytes(trade.price),
        _timestamp_bytes(trade.executed_at),
        (trade.alpaca_exec_id or "").encode("utf-8"),
        (trade.alpaca_account or "").encode("utf-8"),
    )
    body = _SEP.join(fields)
    # Length prefix prevents extension attacks across concatenated trades.
    return len(body).to_bytes(8, "big") + body


def hash_trade(trade: Trade, prev_hash: str) -> str:
    """SHA-256(canonical_repr(trade) || prev_hash_bytes), hex-encoded.

    The chain link: each trade's hash depends on every prior trade
    transitively. Editing trade N invalidates N, N+1, N+2, ..., last.
    """
    if len(prev_hash) != 64:
        raise ValueError(f"prev_hash must be 64 hex chars, got {len(prev_hash)}")
    try:
        prev_bytes = bytes.fromhex(prev_hash)
    except ValueError as e:
        raise ValueError(f"prev_hash must be valid hex: {e}") from e
    h = hashlib.sha256()
    h.update(canonical_repr(trade))
    h.update(prev_bytes)
    return h.hexdigest()


@dataclass(frozen=True, slots=True)
class ChainResult:
    """Result of building a hash chain over a sequence of trades."""

    hashes: tuple[str, ...]
    """Hash for each trade, in input order. hashes[i] == hash_trade(trades[i], hashes[i-1])."""

    root: str
    """The final hash in the chain. This is what we publish + anchor."""

    @property
    def length(self) -> int:
        return len(self.hashes)


def build_chain(trades: list[Trade], prev_root: str = GENESIS_HASH) -> ChainResult:
    """Compute the hash chain for an ordered list of trades.

    If `prev_root` is provided, the chain extends from an existing root
    (this is how we batch new Alpaca trades into an already-anchored chain).
    """
    if not trades:
        return ChainResult(hashes=(), root=prev_root)

    hashes: list[str] = []
    prev = prev_root
    for trade in trades:
        prev = hash_trade(trade, prev)
        hashes.append(prev)
    return ChainResult(hashes=tuple(hashes), root=hashes[-1])


def verify_chain(
    trades: list[Trade],
    expected_hashes: list[str],
    prev_root: str = GENESIS_HASH,
) -> tuple[bool, int | None]:
    """Re-derive the chain and compare against stored hashes.

    Returns (is_valid, first_mismatch_index). If valid, second is None.
    """
    if len(trades) != len(expected_hashes):
        # If the lengths differ we can still report the index where they
        # diverge (the shorter one's last index + 1, or 0 if empty).
        return False, min(len(trades), len(expected_hashes))

    prev = prev_root
    for i, (trade, expected) in enumerate(zip(trades, expected_hashes, strict=True)):
        prev = hash_trade(trade, prev)
        if prev != expected:
            return False, i
    return True, None


def merkle_root(hashes: list[str]) -> str:
    """Compute a Merkle root over a list of hex hashes.

    Reserved for batched anchoring: committing many chain roots (or many
    trade hashes) in a single OpenTimestamps anchor. NOTE: not yet wired
    into any production path - today anchor_root() commits one root at a
    time (see engine/verification/anchor.py). Kept and tested so batch
    anchoring can be enabled later without reimplementing it. We duplicate
    the last node when the level is odd-sized - same convention as Bitcoin
    uses, so verifiers can be reused.
    """
    if not hashes:
        return GENESIS_HASH

    level: list[bytes] = [bytes.fromhex(h) for h in hashes]
    while len(level) > 1:
        if len(level) % 2 == 1:
            level.append(level[-1])
        nxt: list[bytes] = []
        for i in range(0, len(level), 2):
            h = hashlib.sha256()
            h.update(level[i])
            h.update(level[i + 1])
            nxt.append(h.digest())
        level = nxt
    return level[0].hex()
