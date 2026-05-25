"""Tests for the OpenTimestamps anchor wrapper.

We test the dev-stub path (OTS_ANCHORING_ENABLED=false) since the
network-backed path requires an external service we don't want to hit
in unit tests. The stub path exercises the same DB persistence and
verification flow end-to-end.
"""

from __future__ import annotations

from engine.verification import build_chain
from engine.verification.anchor import anchor_root, verify_proof


def test_anchor_round_trips_in_dev_stub_mode(sample_trades) -> None:  # type: ignore[no-untyped-def]
    chain = build_chain(sample_trades)
    proof = anchor_root(chain.root)
    assert proof.root_hash == chain.root
    assert proof.confirmed is False
    assert verify_proof(proof) is True


def test_proof_for_one_root_does_not_verify_for_another(sample_trades) -> None:  # type: ignore[no-untyped-def]
    chain = build_chain(sample_trades)
    proof = anchor_root(chain.root)

    # Construct a proof object claiming a different root.
    forged = proof.__class__(
        root_hash="a" * 64,
        proof_b64=proof.proof_b64,
        confirmed=False,
    )
    assert verify_proof(forged) is False
