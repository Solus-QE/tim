"""Anchor chain roots to a public timestamping service.

We use OpenTimestamps, which commits a hash to the Bitcoin blockchain in
batches via free public calendar servers. Once Bitcoin confirms the batch the
proof is self-verifiable forever without trusting us, the calendars, or anyone
else: a third party can run `ots verify` against the chain root with their own
Bitcoin node and confirm the trades existed before that block.

This module wraps the `opentimestamps` Python library. Anchoring is two-phase
by nature:

    1. anchor_root(root) submits the root to one or more calendars and returns
       a PENDING proof immediately. The calendars have committed to fold the
       root into the next Bitcoin block they aggregate, but Bitcoin hasn't
       confirmed that block yet.
    2. Hours later, upgrade_proof(proof) pulls the completed proof from the
       calendars; it now embeds a Bitcoin block-header attestation and is
       self-verifiable offline.

verify_proof(proof) checks a proof commits to its stated root (and, given a
block-header lookup, that the Bitcoin attestation matches a real block).
inspect_proof(proof) decodes the proof's status for display.

Offline/dev mode (OTS_ANCHORING_ENABLED=false, the default) skips the network
and emits a clearly-marked stub so the rest of the pipeline (DB writes, UI,
tests) runs without internet. A stub is NOT a Bitcoin anchor and never
confirms; verify_proof/inspect_proof report it as `status="stub"` so nothing
downstream can mistake it for a real one.
"""

from __future__ import annotations

import base64
from collections.abc import Callable
from dataclasses import dataclass
from typing import TYPE_CHECKING, Literal

from engine.config import get_settings

if TYPE_CHECKING:  # pragma: no cover - typing only
    from bitcoin.core import CBlockHeader

# Marker for the offline dev stub. A real OTS proof always begins with
# DetachedTimestampFile.HEADER_MAGIC (b"\x00OpenTimestamps\x00\x00Proof\x00..."),
# so this ASCII prefix can never collide with one.
_STUB_PREFIX = b"DEV_STUB_PROOF:"

# Fallback calendars if OTS_CALENDAR_URLS is unset/empty.
_DEFAULT_CALENDARS: tuple[str, ...] = (
    "https://alice.btc.calendar.opentimestamps.org",
    "https://bob.btc.calendar.opentimestamps.org",
    "https://finney.calendar.eternitywall.com",
)

ProofStatus = Literal["stub", "pending", "bitcoin"]


class AnchorError(RuntimeError):
    """Real anchoring failed (e.g. every calendar was unreachable)."""


@dataclass(frozen=True, slots=True)
class AnchorProof:
    """An OpenTimestamps proof for a chain root, base64-encoded for DB storage."""

    root_hash: str
    proof_b64: str
    """Base64 of the .ots DetachedTimestampFile bytes (or the dev stub)."""
    confirmed: bool
    """True once upgrade_proof() has embedded a Bitcoin block-header attestation."""


@dataclass(frozen=True, slots=True)
class ProofInfo:
    """Decoded summary of a proof, for verification and UI display."""

    commits_to_root: bool
    """The proof's committed digest equals the stated root_hash."""
    status: ProofStatus
    bitcoin_height: int | None
    pending_calendars: tuple[str, ...]


def anchor_root(root_hash: str) -> AnchorProof:
    """Submit a chain root to OpenTimestamps and return a (pending) proof.

    With OTS_ANCHORING_ENABLED=false (the dev default) returns a deterministic
    offline stub. Otherwise submits to the configured calendars and returns a
    real, standard .ots proof carrying the calendars' pending attestations.

    Raises AnchorError if real anchoring is enabled but every calendar fails,
    or if root_hash is not a 32-byte SHA-256 hex digest.
    """
    root_bytes = _root_bytes(root_hash)

    if not get_settings().ots_anchoring_enabled:
        stub = _STUB_PREFIX + root_hash.encode("ascii")
        return AnchorProof(root_hash, _b64(stub), confirmed=False)

    detached = _stamp(root_bytes)
    return AnchorProof(root_hash, _b64(_serialize(detached)), confirmed=False)


def upgrade_proof(proof: AnchorProof) -> AnchorProof:
    """Pull completed attestations from the calendars.

    A freshly-anchored proof is "pending": the calendars hold the commitment
    but Bitcoin hasn't confirmed the aggregation block yet (~a few hours).
    Calling this later fetches the upgraded timestamp, which embeds a Bitcoin
    block-header attestation. Returns a new AnchorProof with confirmed=True once
    a Bitcoin attestation is present. Idempotent; safe to retry on a schedule.
    No-op for the dev stub and for already-confirmed proofs.
    """
    if proof.confirmed:
        return proof

    raw = base64.b64decode(proof.proof_b64)
    if raw.startswith(_STUB_PREFIX) or not get_settings().ots_anchoring_enabled:
        return proof

    from opentimestamps.core.timestamp import DetachedTimestampFile

    detached = DetachedTimestampFile.deserialize(_reader(raw))
    changed = _upgrade_tree(detached.timestamp)
    confirmed = _has_bitcoin(detached.timestamp)
    if not changed:
        return proof
    return AnchorProof(proof.root_hash, _b64(_serialize(detached)), confirmed=confirmed)


def verify_proof(
    proof: AnchorProof,
    block_header_lookup: Callable[[int], CBlockHeader] | None = None,
) -> bool:
    """Locally verify a proof commits to its stated root.

    Always checks the proof structurally commits to proof.root_hash. If the
    proof carries a Bitcoin attestation AND block_header_lookup is provided,
    additionally verifies the attested merkleroot against the real block header
    at that height (fully trustless). Without a lookup we can't reach a Bitcoin
    node, so a committing proof verifies True locally and full Bitcoin
    verification is left to a third party running `ots verify` against their own
    node -- which our standard .ots proof supports.
    """
    info = inspect_proof(proof)
    if not info.commits_to_root:
        return False
    if block_header_lookup is not None and info.status == "bitcoin":
        return _verify_bitcoin(proof, block_header_lookup)
    return True


def inspect_proof(proof: AnchorProof) -> ProofInfo:
    """Decode a proof's commitment and strongest attestation, without network."""
    raw = base64.b64decode(proof.proof_b64)

    if raw.startswith(_STUB_PREFIX):
        committed = raw[len(_STUB_PREFIX):].decode("ascii", "replace") == proof.root_hash
        return ProofInfo(committed, "stub", None, ())

    from opentimestamps.core.notary import (
        BitcoinBlockHeaderAttestation,
        PendingAttestation,
    )
    from opentimestamps.core.timestamp import DetachedTimestampFile

    try:
        detached = DetachedTimestampFile.deserialize(_reader(raw))
    except Exception:
        # Undecodable bytes can't commit to anything; callers key on this.
        return ProofInfo(False, "pending", None, ())

    committed = detached.file_digest.hex() == proof.root_hash
    height: int | None = None
    pending: list[str] = []
    for _msg, att in detached.timestamp.all_attestations():
        if isinstance(att, BitcoinBlockHeaderAttestation):
            height = att.height if height is None else min(height, att.height)
        elif isinstance(att, PendingAttestation):
            pending.append(att.uri)

    status: ProofStatus = "bitcoin" if height is not None else "pending"
    return ProofInfo(committed, status, height, tuple(pending))


@dataclass(frozen=True, slots=True)
class AnchorCheck:
    """Result of testing a stored anchor against a freshly recomputed root."""

    root_match: bool | None
    """True: the proof commits to a root equal to the recomputed root.
    False: positive mismatch -- the chain was rewritten, or the anchor root was
    swapped without a backing proof. None: no usable proof, so the anchor can
    neither confirm nor deny; callers should fall back to chain-internal
    validity rather than penalise the chain."""
    status: ProofStatus | None
    bitcoin_height: int | None


def evaluate_anchor(
    anchor_root_hash: str,
    recomputed_root: str,
    ots_proof: str | None,
    confirmed: bool,
) -> AnchorCheck:
    """Decide whether a stored anchor still vouches for a recomputed chain root.

    The anchor vouches (root_match=True) only when the stored OpenTimestamps
    proof commits to the stored anchor root AND that root equals the freshly
    recomputed one. A full DB rewrite changes the recomputed root; swapping in a
    different anchor root leaves the kept proof committing to the old root. Both
    attacks land on root_match=False. A missing proof yields None (indeterminate).
    """
    if not ots_proof:
        return AnchorCheck(None, None, None)

    info = inspect_proof(
        AnchorProof(root_hash=anchor_root_hash, proof_b64=ots_proof, confirmed=confirmed)
    )
    if info.commits_to_root:
        root_match: bool | None = anchor_root_hash == recomputed_root
    else:
        # Proof present but it doesn't back the stored anchor root: either the
        # anchor root was swapped (a rewrite attack) or the stored proof is
        # corrupt. Treat as a positive mismatch so it can't silently pass.
        root_match = False
    return AnchorCheck(root_match, info.status, info.bitcoin_height)


# --------------------------------------------------------------------------
# internals
# --------------------------------------------------------------------------


def _root_bytes(root_hash: str) -> bytes:
    try:
        b = bytes.fromhex(root_hash)
    except ValueError as e:
        raise AnchorError(f"root_hash is not hex: {root_hash!r}") from e
    if len(b) != 32:
        raise AnchorError(
            f"root_hash must be a 32-byte SHA-256 hex digest; got {len(b)} bytes"
        )
    return b


def _calendars() -> tuple[str, ...]:
    raw = (get_settings().ots_calendar_urls or "").strip()
    if not raw:
        return _DEFAULT_CALENDARS
    urls = tuple(u.strip() for u in raw.split(",") if u.strip())
    return urls or _DEFAULT_CALENDARS


def _stamp(root_bytes: bytes) -> object:
    """Submit `root_bytes` to the calendars and return a DetachedTimestampFile."""
    import os

    from opentimestamps.calendar import RemoteCalendar
    from opentimestamps.core.op import OpAppend, OpSHA256
    from opentimestamps.core.timestamp import DetachedTimestampFile, Timestamp

    # The detached file digest is the chain root itself.
    file_timestamp = Timestamp(root_bytes)
    # Nonce the root before it leaves the building: the calendar only ever sees
    # SHA256(root || nonce), never the root, and two identical roots still get
    # distinct calendar commitments. This mirrors what `ots stamp` does.
    nonce = os.urandom(16)
    commitment = file_timestamp.ops.add(OpAppend(nonce)).ops.add(OpSHA256())

    timeout = get_settings().ots_submit_timeout_s
    errors: list[str] = []
    submitted = 0
    for url in _calendars():
        try:
            calendar = RemoteCalendar(url)
            commitment.merge(calendar.submit(commitment.msg, timeout=timeout))
            submitted += 1
        except Exception as e:  # network / HTTP / parse: try the next calendar
            errors.append(f"{url}: {e}")

    if submitted == 0:
        raise AnchorError(
            "no OpenTimestamps calendar accepted the submission: " + "; ".join(errors)
        )
    if not _has_any_attestation(commitment):
        raise AnchorError("calendars returned no attestations for the root")

    return DetachedTimestampFile(OpSHA256(), file_timestamp)


def _upgrade_tree(timestamp: object) -> bool:
    """Replace pending attestations with completed ones, recursively.

    Returns True if anything in the subtree was upgraded.
    """
    from opentimestamps.calendar import CommitmentNotFoundError, RemoteCalendar
    from opentimestamps.core.notary import PendingAttestation

    # Once any node in this subtree has a Bitcoin attestation we're done here;
    # don't re-hit the calendars on every sweep.
    if _has_bitcoin(timestamp):
        return False

    timeout = get_settings().ots_submit_timeout_s
    changed = False
    for att in list(timestamp.attestations):  # type: ignore[attr-defined]
        if not isinstance(att, PendingAttestation):
            continue
        try:
            upgraded = RemoteCalendar(att.uri).get_timestamp(timestamp.msg, timeout=timeout)  # type: ignore[attr-defined]
        except CommitmentNotFoundError:
            continue  # not ready yet
        except Exception:
            continue  # transient calendar/network error; retry next sweep
        timestamp.merge(upgraded)  # type: ignore[attr-defined]
        changed = True

    for child in list(timestamp.ops.values()):  # type: ignore[attr-defined]
        changed |= _upgrade_tree(child)
    return changed


def _verify_bitcoin(
    proof: AnchorProof, lookup: Callable[[int], CBlockHeader]
) -> bool:
    """Verify a Bitcoin attestation's merkleroot against a real block header."""
    from opentimestamps.core.notary import BitcoinBlockHeaderAttestation
    from opentimestamps.core.timestamp import DetachedTimestampFile

    raw = base64.b64decode(proof.proof_b64)
    try:
        detached = DetachedTimestampFile.deserialize(_reader(raw))
    except Exception:
        return False

    for msg, att in detached.timestamp.all_attestations():
        if not isinstance(att, BitcoinBlockHeaderAttestation):
            continue
        try:
            att.verify_against_blockheader(msg, lookup(att.height))
            return True
        except Exception:
            continue
    return False


def _has_bitcoin(timestamp: object) -> bool:
    from opentimestamps.core.notary import BitcoinBlockHeaderAttestation

    return any(
        isinstance(a, BitcoinBlockHeaderAttestation)
        for _m, a in timestamp.all_attestations()  # type: ignore[attr-defined]
    )


def _has_any_attestation(timestamp: object) -> bool:
    return any(True for _ in timestamp.all_attestations())  # type: ignore[attr-defined]


def _serialize(detached: object) -> bytes:
    from opentimestamps.core.serialize import BytesSerializationContext

    ctx = BytesSerializationContext()
    detached.serialize(ctx)  # type: ignore[attr-defined]
    return ctx.getbytes()


def _reader(raw: bytes) -> object:
    from opentimestamps.core.serialize import BytesDeserializationContext

    return BytesDeserializationContext(raw)


def _b64(b: bytes) -> str:
    return base64.b64encode(b).decode("ascii")
