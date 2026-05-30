"""Tests for the tamper-evident hash chain.

These are the load-bearing tests for the entire verification story. If
any of them go red, our trust model is broken.
"""

from __future__ import annotations

from datetime import datetime, timezone
from decimal import Decimal

import pytest

from engine.verification import (
    GENESIS_HASH,
    Trade,
    TradeSide,
    build_chain,
    canonical_repr,
    hash_trade,
    merkle_root,
    verify_chain,
)


class TestCanonicalRepr:
    def test_deterministic(self, sample_trade: Trade) -> None:
        """Same trade -> same bytes, every time."""
        assert canonical_repr(sample_trade) == canonical_repr(sample_trade)

    def test_single_byte_change_breaks_repr(self, sample_trade: Trade) -> None:
        """Changing any field changes the bytes."""
        original = canonical_repr(sample_trade)

        modified_instrument = Trade(
            instrument="AAPLZ",
            side=sample_trade.side,
            qty=sample_trade.qty,
            price=sample_trade.price,
            executed_at=sample_trade.executed_at,
            alpaca_exec_id=sample_trade.alpaca_exec_id,
            alpaca_account=sample_trade.alpaca_account,
        )
        assert canonical_repr(modified_instrument) != original

        modified_qty = Trade(
            instrument=sample_trade.instrument,
            side=sample_trade.side,
            qty=Decimal("10.00000001"),
            price=sample_trade.price,
            executed_at=sample_trade.executed_at,
            alpaca_exec_id=sample_trade.alpaca_exec_id,
            alpaca_account=sample_trade.alpaca_account,
        )
        assert canonical_repr(modified_qty) != original

        modified_price = Trade(
            instrument=sample_trade.instrument,
            side=sample_trade.side,
            qty=sample_trade.qty,
            price=Decimal("210.51"),
            executed_at=sample_trade.executed_at,
            alpaca_exec_id=sample_trade.alpaca_exec_id,
            alpaca_account=sample_trade.alpaca_account,
        )
        assert canonical_repr(modified_price) != original

    def test_timezone_normalized_to_utc(self, sample_trade: Trade) -> None:
        """The same instant expressed in a different timezone must hash identically.

        Python's `==` on datetimes compares *instants*, so a UTC and a US/Eastern
        datetime for the same moment are equal. What we care about: a Trade
        constructed from either tz produces the same canonical bytes.
        """
        from datetime import timedelta, timezone as tz

        # Same instant, expressed in a different timezone offset.
        offset = tz(timedelta(hours=-5))
        shifted = sample_trade.executed_at.astimezone(offset)
        # Sanity: wallclock differs (different .hour / .tzinfo).
        assert shifted.hour != sample_trade.executed_at.hour
        assert shifted.utcoffset() != sample_trade.executed_at.utcoffset()

        modified = Trade(
            instrument=sample_trade.instrument,
            side=sample_trade.side,
            qty=sample_trade.qty,
            price=sample_trade.price,
            executed_at=shifted,
            alpaca_exec_id=sample_trade.alpaca_exec_id,
            alpaca_account=sample_trade.alpaca_account,
        )
        assert canonical_repr(modified) == canonical_repr(sample_trade)

    def test_rejects_naive_datetime(self) -> None:
        with pytest.raises(ValueError, match="timezone-aware"):
            Trade(
                instrument="AAPL",
                side=TradeSide.BUY,
                qty=Decimal("1"),
                price=Decimal("100"),
                executed_at=datetime(2026, 1, 1, 12, 0, 0),  # noqa: DTZ001 - intentional naive
                alpaca_exec_id=None,
                alpaca_account=None,
            )

    def test_rejects_negative_qty(self) -> None:
        with pytest.raises(ValueError, match="positive"):
            Trade(
                instrument="AAPL",
                side=TradeSide.BUY,
                qty=Decimal("-1"),
                price=Decimal("100"),
                executed_at=datetime(2026, 1, 1, 12, 0, 0, tzinfo=timezone.utc),
                alpaca_exec_id=None,
                alpaca_account=None,
            )

    def test_decimal_precision_does_not_affect_hash(self) -> None:
        """Decimal('25'), Decimal('25.00'), Decimal('25.00000000') must hash
        identically. Postgres Numeric pads on read, so equating *value* (not
        *precision*) is required to avoid spurious chain mismatches."""
        base = Trade(
            instrument="AAPL",
            side=TradeSide.BUY,
            qty=Decimal("25"),
            price=Decimal("204.64"),
            executed_at=datetime(2026, 1, 1, 12, 0, 0, tzinfo=timezone.utc),
            alpaca_exec_id="e",
            alpaca_account="U",
        )
        padded = Trade(
            instrument="AAPL",
            side=TradeSide.BUY,
            qty=Decimal("25.00000000"),
            price=Decimal("204.64000000"),
            executed_at=datetime(2026, 1, 1, 12, 0, 0, tzinfo=timezone.utc),
            alpaca_exec_id="e",
            alpaca_account="U",
        )
        also_padded = Trade(
            instrument="AAPL",
            side=TradeSide.BUY,
            qty=Decimal("25.00"),
            price=Decimal("204.6400"),
            executed_at=datetime(2026, 1, 1, 12, 0, 0, tzinfo=timezone.utc),
            alpaca_exec_id="e",
            alpaca_account="U",
        )
        assert canonical_repr(base) == canonical_repr(padded)
        assert canonical_repr(base) == canonical_repr(also_padded)
        assert hash_trade(base, GENESIS_HASH) == hash_trade(padded, GENESIS_HASH)

    def test_decimal_value_changes_still_change_hash(self) -> None:
        """Sanity: precision-equivalence does not mean *value*-equivalence."""
        a = Trade(
            instrument="AAPL",
            side=TradeSide.BUY,
            qty=Decimal("25"),
            price=Decimal("204.64"),
            executed_at=datetime(2026, 1, 1, 12, 0, 0, tzinfo=timezone.utc),
            alpaca_exec_id="e",
            alpaca_account="U",
        )
        b = Trade(
            instrument="AAPL",
            side=TradeSide.BUY,
            qty=Decimal("25.00000001"),  # one satoshi more
            price=Decimal("204.64"),
            executed_at=datetime(2026, 1, 1, 12, 0, 0, tzinfo=timezone.utc),
            alpaca_exec_id="e",
            alpaca_account="U",
        )
        assert canonical_repr(a) != canonical_repr(b)

    def test_rejects_nul_in_string_field(self) -> None:
        with pytest.raises(ValueError, match="NUL"):
            Trade(
                instrument="AA\x00PL",
                side=TradeSide.BUY,
                qty=Decimal("1"),
                price=Decimal("100"),
                executed_at=datetime(2026, 1, 1, 12, 0, 0, tzinfo=timezone.utc),
                alpaca_exec_id=None,
                alpaca_account=None,
            )


class TestHashTrade:
    def test_deterministic(self, sample_trade: Trade) -> None:
        h1 = hash_trade(sample_trade, GENESIS_HASH)
        h2 = hash_trade(sample_trade, GENESIS_HASH)
        assert h1 == h2
        assert len(h1) == 64

    def test_different_prev_changes_output(self, sample_trade: Trade) -> None:
        h_genesis = hash_trade(sample_trade, GENESIS_HASH)
        other_prev = "f" * 64
        h_other = hash_trade(sample_trade, other_prev)
        assert h_genesis != h_other

    def test_rejects_bad_prev_hash(self, sample_trade: Trade) -> None:
        with pytest.raises(ValueError, match="64 hex chars"):
            hash_trade(sample_trade, "deadbeef")
        with pytest.raises(ValueError, match="valid hex"):
            hash_trade(sample_trade, "z" * 64)


class TestBuildChain:
    def test_empty_chain(self) -> None:
        result = build_chain([])
        assert result.hashes == ()
        assert result.root == GENESIS_HASH
        assert result.length == 0

    def test_chain_length_matches_input(self, sample_trades: list[Trade]) -> None:
        result = build_chain(sample_trades)
        assert result.length == len(sample_trades)
        assert result.root == result.hashes[-1]

    def test_chain_links_correctly(self, sample_trades: list[Trade]) -> None:
        result = build_chain(sample_trades)
        # hashes[0] = hash(trade0, GENESIS)
        assert result.hashes[0] == hash_trade(sample_trades[0], GENESIS_HASH)
        # hashes[1] = hash(trade1, hashes[0])
        assert result.hashes[1] == hash_trade(sample_trades[1], result.hashes[0])
        # hashes[2] = hash(trade2, hashes[1])
        assert result.hashes[2] == hash_trade(sample_trades[2], result.hashes[1])

    def test_chain_extends_from_existing_root(self, sample_trades: list[Trade]) -> None:
        """A second batch builds on top of a published prior root."""
        first_batch = build_chain(sample_trades[:1])
        second_batch = build_chain(sample_trades[1:], prev_root=first_batch.root)
        # The continuation should match a single chain built from scratch.
        full = build_chain(sample_trades)
        assert second_batch.root == full.root


class TestVerifyChain:
    def test_valid_chain_passes(self, sample_trades: list[Trade]) -> None:
        chain = build_chain(sample_trades)
        is_valid, mismatch = verify_chain(sample_trades, list(chain.hashes))
        assert is_valid is True
        assert mismatch is None

    def test_tampered_first_trade_detected(self, sample_trades: list[Trade]) -> None:
        """Modify trade[0]'s price - verify_chain must catch it at index 0."""
        chain = build_chain(sample_trades)
        tampered = list(sample_trades)
        tampered[0] = Trade(
            instrument=sample_trades[0].instrument,
            side=sample_trades[0].side,
            qty=sample_trades[0].qty,
            price=sample_trades[0].price + Decimal("0.01"),
            executed_at=sample_trades[0].executed_at,
            alpaca_exec_id=sample_trades[0].alpaca_exec_id,
            alpaca_account=sample_trades[0].alpaca_account,
        )
        is_valid, mismatch = verify_chain(tampered, list(chain.hashes))
        assert is_valid is False
        assert mismatch == 0

    def test_tampered_middle_trade_detected(self, sample_trades: list[Trade]) -> None:
        """Modify trade[1] - verify_chain must catch it at index 1 (and 2 would
        also break, but we report the first)."""
        chain = build_chain(sample_trades)
        tampered = list(sample_trades)
        tampered[1] = Trade(
            instrument=sample_trades[1].instrument,
            side=sample_trades[1].side,
            qty=sample_trades[1].qty + Decimal("1"),
            price=sample_trades[1].price,
            executed_at=sample_trades[1].executed_at,
            alpaca_exec_id=sample_trades[1].alpaca_exec_id,
            alpaca_account=sample_trades[1].alpaca_account,
        )
        is_valid, mismatch = verify_chain(tampered, list(chain.hashes))
        assert is_valid is False
        assert mismatch == 1

    def test_missing_trade_detected(self, sample_trades: list[Trade]) -> None:
        """Drop a trade - lengths mismatch and we report it."""
        chain = build_chain(sample_trades)
        is_valid, mismatch = verify_chain(sample_trades[:2], list(chain.hashes))
        assert is_valid is False
        assert mismatch == 2

    def test_extra_trade_detected(self, sample_trades: list[Trade]) -> None:
        """Append an unexpected trade - lengths mismatch."""
        chain = build_chain(sample_trades)
        extra = Trade(
            instrument="EXTRA",
            side=TradeSide.BUY,
            qty=Decimal("1"),
            price=Decimal("1"),
            executed_at=datetime(2026, 2, 1, 12, 0, 0, tzinfo=timezone.utc),
            alpaca_exec_id="forged",
            alpaca_account="U1",
        )
        is_valid, mismatch = verify_chain([*sample_trades, extra], list(chain.hashes))
        assert is_valid is False
        assert mismatch == len(chain.hashes)


class TestMerkleRoot:
    def test_empty(self) -> None:
        assert merkle_root([]) == GENESIS_HASH

    def test_single(self, sample_trades: list[Trade]) -> None:
        chain = build_chain(sample_trades[:1])
        # Single-leaf merkle tree is the leaf itself.
        assert merkle_root(list(chain.hashes)) == chain.hashes[0]

    def test_even_leaves_deterministic(self, sample_trades: list[Trade]) -> None:
        chain = build_chain(sample_trades[:2])
        assert merkle_root(list(chain.hashes)) == merkle_root(list(chain.hashes))

    def test_odd_leaves_uses_bitcoin_style_duplication(self, sample_trades: list[Trade]) -> None:
        """3 leaves -> we duplicate the last to make 4. Verify the construction
        matches a manual computation."""
        import hashlib

        chain = build_chain(sample_trades)
        h0, h1, h2 = chain.hashes
        # Level 1: pair (h0, h1), pair (h2, h2)
        l1_a = hashlib.sha256(bytes.fromhex(h0) + bytes.fromhex(h1)).digest()
        l1_b = hashlib.sha256(bytes.fromhex(h2) + bytes.fromhex(h2)).digest()
        # Level 2: pair the two L1 nodes
        expected_root = hashlib.sha256(l1_a + l1_b).hexdigest()
        assert merkle_root(list(chain.hashes)) == expected_root


class TestEndToEndScenario:
    """The 'investor verifies a trader's claim' user flow, in code."""

    def test_investor_can_independently_verify(self, sample_trades: list[Trade]) -> None:
        # Trader publishes their chain root.
        published = build_chain(sample_trades)

        # Investor receives the trade list (e.g. from our /verify endpoint).
        # They rebuild the chain themselves with no trust in our infra.
        rebuilt = build_chain(sample_trades)

        # If our published root matches theirs, the trades are authentic.
        assert rebuilt.root == published.root

    def test_trader_cannot_quietly_swap_a_losing_trade_for_a_winner(
        self, sample_trades: list[Trade]
    ) -> None:
        # Trader publishes a chain.
        published = build_chain(sample_trades)

        # Later, trader tries to retroactively turn a loss into a win by
        # editing the sell price of trade[1] upward.
        forged = list(sample_trades)
        forged[1] = Trade(
            instrument=sample_trades[1].instrument,
            side=sample_trades[1].side,
            qty=sample_trades[1].qty,
            price=Decimal("999.00"),  # absurd "win"
            executed_at=sample_trades[1].executed_at,
            alpaca_exec_id=sample_trades[1].alpaca_exec_id,
            alpaca_account=sample_trades[1].alpaca_account,
        )
        forged_chain = build_chain(forged)

        # The forged root cannot match the published one.
        assert forged_chain.root != published.root

        # And verify_chain pinpoints the lie.
        is_valid, idx = verify_chain(forged, list(published.hashes))
        assert is_valid is False
        assert idx == 1
