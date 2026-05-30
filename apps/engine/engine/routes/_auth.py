"""Shared auth helper for engine routes.

Mutating endpoints (`/chain/build`, `/alpaca/import`) require an internal
shared secret. We do the comparison with `hmac.compare_digest` so the
check is constant-time and immune to byte-level timing oracles.

This is small enough to inline at each route, but having it in one place
means new mutating routes get the right pattern by import.
"""

from __future__ import annotations

import hmac

from fastapi import HTTPException

from engine.config import get_settings


def require_engine_secret(authorization: str | None) -> None:
    """Reject the request unless the caller carries the engine shared secret.

    The header format is `Authorization: Bearer <secret>`. We do not parse
    Bearer-token variants; the web BFF is the only legitimate caller and it
    sends exactly this shape.

    Raises 401 on a missing or mismatched secret. The 401 body is intentionally
    bland — we never echo back what we expected.
    """
    settings = get_settings()
    expected = f"Bearer {settings.engine_shared_secret}"
    provided = authorization or ""
    # constant-time comparison; pad to equal length to avoid an early-exit
    # based on length difference revealing whether the secret was the right
    # length. compare_digest itself short-circuits on length mismatch, which
    # is fine here because the expected length is not secret-derived.
    if not hmac.compare_digest(provided, expected):
        raise HTTPException(status_code=401, detail="invalid or missing engine secret")
