"""Tests for the OpenTimestamps anchor wrapper.

Two paths are covered:

  * the offline dev stub (OTS_ANCHORING_ENABLED=false) -- exercises the DB
    persistence + verification flow without any network;
  * the real OpenTimestamps path, with the calendar network calls mocked so no
    external service is hit. These prove the proof is a valid, re-parseable
    standard .ots that commits to the root, carries the calendars' pending
    attestations, upgrades to a Bitcoin attestation, and verifies.
"""

from __future__ import annotations

import base64

import pytest

from engine.config import get_settings
from engine.verification import build_chain
from engine.verification.anchor import (
    AnchorError,
    AnchorProof,
    anchor_root,
    evaluate_anchor,
    inspect_proof,
    upgrade_proof,
    verify_proof,
)

# --------------------------------------------------------------------------
# dev stub path (no network)
# --------------------------------------------------------------------------


def test_anchor_round_trips_in_dev_stub_mode(sample_trades) -> None:  # type: ignore[no-untyped-def]
    chain = build_chain(sample_trades)
    proof = anchor_root(chain.root)
    assert proof.root_hash == chain.root
    assert proof.confirmed is False
    assert verify_proof(proof) is True

    info = inspect_proof(proof)
    assert info.status == "stub"
    assert info.commits_to_root is True
    assert info.bitcoin_height is None


def test_proof_for_one_root_does_not_verify_for_another(sample_trades) -> None:  # type: ignore[no-untyped-def]
    chain = build_chain(sample_trades)
    proof = anchor_root(chain.root)
    forged = AnchorProof(root_hash="a" * 64, proof_b64=proof.proof_b64, confirmed=False)
    assert verify_proof(forged) is False
    assert inspect_proof(forged).commits_to_root is False


def test_upgrade_is_a_noop_for_the_dev_stub(sample_trades) -> None:  # type: ignore[no-untyped-def]
    chain = build_chain(sample_trades)
    proof = anchor_root(chain.root)
    assert upgrade_proof(proof) == proof


# --------------------------------------------------------------------------
# real OTS path (calendar network mocked)
# --------------------------------------------------------------------------

_BITCOIN_HEIGHT = 800_000


class _FakeCalendar:
    """Stand-in for opentimestamps.calendar.RemoteCalendar.

    submit() returns a Timestamp carrying a PendingAttestation; get_timestamp()
    returns the commitment upgraded with a Bitcoin block-header attestation,
    simulating a confirmed aggregation block.
    """

    def __init__(self, url: str, user_agent: str = "test") -> None:
        self.url = url

    def submit(self, digest: bytes, timeout: float | None = None):  # type: ignore[no-untyped-def]
        from opentimestamps.core.notary import PendingAttestation
        from opentimestamps.core.timestamp import Timestamp

        ts = Timestamp(digest)
        ts.attestations.add(PendingAttestation(self.url))
        return ts

    def get_timestamp(self, commitment: bytes, timeout: float | None = None):  # type: ignore[no-untyped-def]
        from opentimestamps.core.notary import (
            BitcoinBlockHeaderAttestation,
            PendingAttestation,
        )
        from opentimestamps.core.timestamp import Timestamp

        ts = Timestamp(commitment)
        ts.attestations.add(PendingAttestation(self.url))
        ts.attestations.add(BitcoinBlockHeaderAttestation(_BITCOIN_HEIGHT))
        return ts


@pytest.fixture
def ots_enabled(monkeypatch):  # type: ignore[no-untyped-def]
    monkeypatch.setenv("OTS_ANCHORING_ENABLED", "true")
    # A single fake calendar so the stamp loop doesn't iterate the real defaults.
    monkeypatch.setenv("OTS_CALENDAR_URLS", "https://cal.test.example")
    monkeypatch.setattr("opentimestamps.calendar.RemoteCalendar", _FakeCalendar)
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


def test_real_anchor_produces_a_standard_parseable_proof(ots_enabled, sample_trades) -> None:  # type: ignore[no-untyped-def]
    from opentimestamps.core.timestamp import DetachedTimestampFile

    chain = build_chain(sample_trades)
    proof = anchor_root(chain.root)

    assert proof.root_hash == chain.root
    assert proof.confirmed is False

    raw = base64.b64decode(proof.proof_b64)
    # A genuine .ots file, not a stub: it begins with the OTS header magic.
    assert raw.startswith(DetachedTimestampFile.HEADER_MAGIC)

    info = inspect_proof(proof)
    assert info.commits_to_root is True
    assert info.status == "pending"
    assert "https://cal.test.example" in info.pending_calendars
    assert verify_proof(proof) is True


def test_real_proof_does_not_verify_for_a_different_root(ots_enabled, sample_trades) -> None:  # type: ignore[no-untyped-def]
    chain = build_chain(sample_trades)
    proof = anchor_root(chain.root)
    forged = AnchorProof(root_hash="b" * 64, proof_b64=proof.proof_b64, confirmed=False)
    assert verify_proof(forged) is False
    assert inspect_proof(forged).commits_to_root is False


def test_upgrade_embeds_a_bitcoin_attestation(ots_enabled, sample_trades) -> None:  # type: ignore[no-untyped-def]
    chain = build_chain(sample_trades)
    proof = anchor_root(chain.root)
    assert proof.confirmed is False

    upgraded = upgrade_proof(proof)
    assert upgraded.confirmed is True
    assert upgraded.root_hash == chain.root

    info = inspect_proof(upgraded)
    assert info.status == "bitcoin"
    assert info.bitcoin_height == _BITCOIN_HEIGHT
    assert verify_proof(upgraded) is True


def test_anchor_raises_when_every_calendar_fails(monkeypatch, sample_trades) -> None:  # type: ignore[no-untyped-def]
    class _DeadCalendar(_FakeCalendar):
        def submit(self, digest, timeout=None):  # type: ignore[no-untyped-def]
            raise OSError("calendar unreachable")

    monkeypatch.setenv("OTS_ANCHORING_ENABLED", "true")
    monkeypatch.setenv("OTS_CALENDAR_URLS", "https://dead.example")
    monkeypatch.setattr("opentimestamps.calendar.RemoteCalendar", _DeadCalendar)
    get_settings.cache_clear()
    try:
        chain = build_chain(sample_trades)
        with pytest.raises(AnchorError):
            anchor_root(chain.root)
    finally:
        get_settings.cache_clear()


def test_verify_against_a_real_block_header(ots_enabled, sample_trades) -> None:  # type: ignore[no-untyped-def]
    from opentimestamps.core.notary import BitcoinBlockHeaderAttestation
    from opentimestamps.core.serialize import BytesDeserializationContext
    from opentimestamps.core.timestamp import DetachedTimestampFile

    chain = build_chain(sample_trades)
    proof = upgrade_proof(anchor_root(chain.root))

    # The message a Bitcoin attestation commits to IS the block merkleroot.
    detached = DetachedTimestampFile.deserialize(
        BytesDeserializationContext(base64.b64decode(proof.proof_b64))
    )
    merkleroots = [
        msg
        for msg, att in detached.timestamp.all_attestations()
        if isinstance(att, BitcoinBlockHeaderAttestation)
    ]
    assert merkleroots

    class _Header:
        def __init__(self, root: bytes) -> None:
            self.hashMerkleRoot = root
            self.nTime = 1_600_000_000

    def good(height: int) -> "_Header":
        return _Header(merkleroots[0])

    def bad(height: int) -> "_Header":
        return _Header(b"\x00" * 32)

    # `good`/`bad` return a minimal duck-typed block-header stub (only the
    # fields verify_proof reads); pyright wants the concrete CBlockHeader.
    assert verify_proof(proof, block_header_lookup=good) is True  # type: ignore[arg-type]
    assert verify_proof(proof, block_header_lookup=bad) is False  # type: ignore[arg-type]


# --------------------------------------------------------------------------
# evaluate_anchor -- the verify-route anti-rewrite check
# --------------------------------------------------------------------------


def test_evaluate_anchor_vouches_for_matching_stub(sample_trades) -> None:  # type: ignore[no-untyped-def]
    chain = build_chain(sample_trades)
    proof = anchor_root(chain.root)  # dev stub committing to chain.root
    check = evaluate_anchor(chain.root, chain.root, proof.proof_b64, False)
    assert check.root_match is True
    assert check.status == "stub"


def test_evaluate_anchor_is_indeterminate_without_a_proof(sample_trades) -> None:  # type: ignore[no-untyped-def]
    chain = build_chain(sample_trades)
    check = evaluate_anchor(chain.root, chain.root, None, False)
    # No proof -> can't confirm or deny; don't penalise the chain.
    assert check.root_match is None


def test_evaluate_anchor_flags_a_rewritten_chain(sample_trades) -> None:  # type: ignore[no-untyped-def]
    # Anchor committed to the real root; the chain is later rewritten so the
    # recomputed root differs. The anchor no longer vouches for it.
    chain = build_chain(sample_trades)
    proof = anchor_root(chain.root)
    rewritten_root = "f" * 64
    check = evaluate_anchor(chain.root, rewritten_root, proof.proof_b64, False)
    assert check.root_match is False


def test_evaluate_anchor_flags_a_swapped_anchor_root(ots_enabled, sample_trades) -> None:  # type: ignore[no-untyped-def]
    # The strongest case: an attacker rewrites the chain AND overwrites the
    # stored anchor root to the new root, but keeps the old proof (which commits
    # to the ORIGINAL root). anchor_root == recomputed_root, yet the proof
    # doesn't back it -> still a mismatch.
    chain = build_chain(sample_trades)
    proof = anchor_root(chain.root)  # real proof committing to the true root
    forged_root = "c" * 64
    check = evaluate_anchor(forged_root, forged_root, proof.proof_b64, False)
    assert check.root_match is False


def test_evaluate_anchor_vouches_for_matching_real_proof(ots_enabled, sample_trades) -> None:  # type: ignore[no-untyped-def]
    chain = build_chain(sample_trades)
    proof = anchor_root(chain.root)
    check = evaluate_anchor(chain.root, chain.root, proof.proof_b64, proof.confirmed)
    assert check.root_match is True
    assert check.status == "pending"
