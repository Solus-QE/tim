"""Upgrade pending OpenTimestamps anchors with their Bitcoin attestation.

A freshly-created anchor is "pending": the calendars hold the commitment but
Bitcoin hasn't confirmed the aggregation block yet (~a few hours). This sweeps
every unconfirmed anchor, asks the calendars for the completed proof, and
persists the upgrade once a Bitcoin attestation is available -- flipping
`confirmed` and stamping `confirmed_at`.

Run it on a schedule (e.g. an hourly cron) anywhere OTS_ANCHORING_ENABLED=true:

    uv run tim-upgrade-anchors

With anchoring disabled (the dev default, stub proofs) every proof upgrades to
itself, so this is a harmless no-op.
"""

from __future__ import annotations

import argparse
from datetime import UTC, datetime

from sqlalchemy import select

from engine.db import VerificationAnchorRow, get_session
from engine.verification.anchor import AnchorProof, upgrade_proof


def upgrade_pending_anchors(*, verbose: bool = True) -> tuple[int, int]:
    """Try to upgrade every unconfirmed anchor.

    Returns (checked, newly_confirmed). get_session() commits on clean exit, so
    persisted proof/confirmed changes are written when the block exits cleanly.
    """
    checked = 0
    newly_confirmed = 0
    with get_session() as session:
        rows = session.scalars(
            select(VerificationAnchorRow).where(VerificationAnchorRow.confirmed.is_(False))
        ).all()
        for row in rows:
            if not row.ots_proof:
                continue
            checked += 1
            try:
                upgraded = upgrade_proof(
                    AnchorProof(
                        root_hash=row.root_hash,
                        proof_b64=row.ots_proof,
                        confirmed=row.confirmed,
                    )
                )
            except Exception as e:  # one bad anchor shouldn't stop the sweep
                if verbose:
                    print(f"  ! {row.root_hash[:12]}...: upgrade failed: {e}")
                continue
            if upgraded.proof_b64 == row.ots_proof and upgraded.confirmed == row.confirmed:
                continue  # still pending; nothing to persist
            row.ots_proof = upgraded.proof_b64
            if upgraded.confirmed and not row.confirmed:
                row.confirmed = True
                row.confirmed_at = datetime.now(UTC)
                newly_confirmed += 1
                if verbose:
                    print(f"  + {row.root_hash[:12]}...: confirmed on Bitcoin")
    if verbose:
        print(f"checked {checked} pending anchor(s); {newly_confirmed} newly confirmed")
    return checked, newly_confirmed


def main() -> None:
    argparse.ArgumentParser(description="Upgrade pending OpenTimestamps anchors.").parse_args()
    upgrade_pending_anchors()


if __name__ == "__main__":
    main()
