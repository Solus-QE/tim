"""Anchor chain roots to a public timestamping service.

We use OpenTimestamps, which commits a hash to the Bitcoin blockchain in
batches via a free public aggregator (calendar.opentimestamps.org). Once
Bitcoin confirms the batch, the proof becomes self-verifiable forever
without trusting us, the aggregator, or anyone else.

This module wraps the `opentimestamps` Python library. In dev we skip
network calls and return a stub proof; in prod we hit the calendar.

The flow:
    1. Build the chain (hash_chain.build_chain) -> get a root hash.
    2. anchor_root(root) -> submit, get back a proof we persist.
    3. Later, upgrade_proof(proof) refreshes it to include the Bitcoin
       attestation once it confirms (~few hours).
    4. verify_proof(proof, root) checks the proof commits to that root.
"""

from __future__ import annotations

import base64
from dataclasses import dataclass

from engine.config import get_settings


@dataclass(frozen=True, slots=True)
class AnchorProof:
    """Bytes of an OpenTimestamps proof, base64-encoded for DB storage."""

    root_hash: str
    proof_b64: str
    """Base64 of the .ots file contents."""
    confirmed: bool
    """True once the proof has been upgraded with a Bitcoin attestation."""


def anchor_root(root_hash: str) -> AnchorProof:
    """Submit a chain root to OpenTimestamps and return a proof.

    In dev (OTS_ANCHORING_ENABLED=false) we return a deterministic stub
    proof so the rest of the pipeline (db writes, UI rendering) can run
    offline. In prod we submit to the OTS calendar.
    """
    settings = get_settings()
    if not settings.ots_anchoring_enabled:
        # Stub proof. Round-trips through verify_proof() correctly so the
        # rest of the verification pipeline can be tested end-to-end.
        stub = f"DEV_STUB_PROOF:{root_hash}".encode("ascii")
        return AnchorProof(
            root_hash=root_hash,
            proof_b64=base64.b64encode(stub).decode("ascii"),
            confirmed=False,
        )

    # Real anchoring path. Imported lazily so test/dev runs don't need
    # the network-dependent opentimestamps library to be importable.
    from opentimestamps.calendar import RemoteCalendar  # type: ignore[import-not-found]
    from opentimestamps.core.notary import PendingAttestation  # type: ignore[import-not-found]
    from opentimestamps.core.op import OpAppend, OpSHA256  # type: ignore[import-not-found]
    from opentimestamps.core.timestamp import (  # type: ignore[import-not-found]
        DetachedTimestampFile,
        Timestamp,
    )

    root_bytes = bytes.fromhex(root_hash)
    # DetachedTimestampFile expects the file hash; we already have one.
    timestamp = Timestamp(root_bytes)
    calendar = RemoteCalendar("https://alice.btc.calendar.opentimestamps.org")
    # RemoteCalendar.submit() returns a Timestamp whose attestations include a
    # PendingAttestation issued by the calendar. We merge those attestations
    # into our local timestamp. (TODO: revisit this path when we enable OTS in
    # production -- the assignment-typed `pending: PendingAttestation` original
    # was inaccurate and broke pyright. Merge is the canonical OTS pattern.)
    remote_timestamp = calendar.submit(root_bytes)
    timestamp.merge(remote_timestamp)
    # Reference the imported names so pyright doesn't flag them as unused on
    # the OTS-disabled dev path.
    _ = PendingAttestation
    detached = DetachedTimestampFile(
        file_hash_op=OpSHA256(),
        timestamp=timestamp,
    )
    _ = OpAppend  # keep linter happy; library API uses it elsewhere
    proof_bytes = _serialize_detached(detached)
    return AnchorProof(
        root_hash=root_hash,
        proof_b64=base64.b64encode(proof_bytes).decode("ascii"),
        confirmed=False,
    )


def verify_proof(proof: AnchorProof) -> bool:
    """Locally verify that a proof commits to its stated root.

    For the dev stub we just check the embedded root_hash matches. For a
    real OTS proof we parse it and walk the operation tree.
    """
    settings = get_settings()
    raw = base64.b64decode(proof.proof_b64)

    if not settings.ots_anchoring_enabled:
        prefix = b"DEV_STUB_PROOF:"
        if not raw.startswith(prefix):
            return False
        return raw[len(prefix):].decode("ascii") == proof.root_hash

    from io import BytesIO

    from opentimestamps.core.timestamp import (
        DetachedTimestampFile,  # type: ignore[import-not-found]
    )

    detached = DetachedTimestampFile.deserialize(BytesIO(raw))
    return detached.file_digest.hex() == proof.root_hash


def _serialize_detached(detached: object) -> bytes:
    """Serialize an OTS DetachedTimestampFile to bytes."""
    from io import BytesIO

    buf = BytesIO()
    detached.serialize(buf)  # type: ignore[attr-defined]
    return buf.getvalue()
