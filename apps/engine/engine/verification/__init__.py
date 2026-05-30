"""Cryptographic verification of trader track records.

The premise: anyone can claim a track record. Nobody else can prove one.
This module turns a sequence of executed trades (read from Alpaca) into a
tamper-evident hash chain anchored to a public timestamping service
(OpenTimestamps -> Bitcoin). Once anchored, any retroactive edit to a
historical trade is mathematically detectable: the chain breaks.

Public API:
    Trade: dataclass mirroring a row in the `trades` table.
    canonical_repr(trade): deterministic bytes used as the hash input.
    hash_trade(trade, prev_hash): SHA-256 of canonical_repr || prev_hash.
    build_chain(trades): list[Trade] -> ChainResult (hashes + final root).
    verify_chain(trades, expected_hashes): does the chain still match?
    merkle_root(hashes): batched anchor commitment.
"""

from .hash_chain import (
    GENESIS_HASH,
    ChainResult,
    Trade,
    TradeSide,
    build_chain,
    canonical_repr,
    hash_trade,
    merkle_root,
    verify_chain,
)

__all__ = [
    "GENESIS_HASH",
    "ChainResult",
    "Trade",
    "TradeSide",
    "build_chain",
    "canonical_repr",
    "hash_trade",
    "merkle_root",
    "verify_chain",
]
