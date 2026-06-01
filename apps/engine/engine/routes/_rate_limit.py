"""Minimal in-process rate limiter for the engine's public routes.

The web BFF in front of the engine has its own per-IP limiter for requests
that come from the browser. But the engine's public routes
(`/verify/{slug}`, `/mirror/{slug}`, `/stress/run`, `/stress/interview`)
can be hit directly if the engine port is exposed — pre-launch we run it
on localhost, but a future deploy that puts it behind a public hostname
shouldn't be one config-file away from a DoS surface.

Single-instance, single-process, no shared store. That's enough for the
single-process uvicorn we ship today. When we go horizontal we swap the
storage backend; the call sites don't change.

Fixed-window counter per (bucket, identifier) pair. We do a lazy sweep of
expired entries so the in-memory dict doesn't grow without bound under
sustained load.
"""

from __future__ import annotations

import hashlib
import threading
import time
from dataclasses import dataclass

from fastapi import HTTPException, Request


@dataclass(slots=True)
class _Counter:
    count: int
    reset_at: float


_STORE: dict[str, _Counter] = {}
_LOCK = threading.Lock()
_SWEEP_EVERY = 1024


@dataclass(slots=True)
class _SweepState:
    ops_since_sweep: int = 0


_SWEEP_STATE = _SweepState()


def _sweep(now: float) -> None:
    """Drop up to 64 expired entries — cheap, bounded, no full-scan."""
    for checked, (key, value) in enumerate(list(_STORE.items()), start=1):
        if value.reset_at <= now:
            _STORE.pop(key, None)
        if checked >= 64:
            break


def _client_id(request: Request) -> str:
    """Best-effort, hashed identifier for the caller.

    Prefer X-Forwarded-For (the BFF / load balancer's view of the real
    client); fall back to X-Real-IP, then the socket peer. The resolved IP
    is hashed (truncated SHA-256) before it becomes part of the counter key,
    so we never retain a raw IP in the in-memory store — matching the web
    limiter's posture and keeping in-memory state defensible under audit.
    """
    xff = request.headers.get("x-forwarded-for", "")
    real = request.headers.get("x-real-ip", "")
    primary = (xff.split(",", 1)[0].strip() if xff else "") or real
    if not primary and request.client is not None:
        primary = request.client.host
    ip = primary or "unknown"
    return hashlib.sha256(ip.encode("utf-8")).hexdigest()[:16]


def rate_limit(request: Request, *, bucket: str, limit: int, window_s: float) -> None:
    """Raise 429 when the caller has exceeded `limit` hits in `window_s`.

    Bucket strings let one route distinguish its limit from another's
    (e.g. `"stress:run"` vs `"stress:interview"`). The identifier is
    derived from request headers, not anything the caller supplies in the
    body — so the limit can't be trivially bypassed by tweaking JSON.
    """
    now = time.monotonic()
    key = f"{bucket}::{_client_id(request)}"

    with _LOCK:
        _SWEEP_STATE.ops_since_sweep += 1
        if _SWEEP_STATE.ops_since_sweep >= _SWEEP_EVERY:
            _SWEEP_STATE.ops_since_sweep = 0
            _sweep(now)

        existing = _STORE.get(key)
        if existing is None or existing.reset_at <= now:
            _STORE[key] = _Counter(count=1, reset_at=now + window_s)
            return
        if existing.count >= limit:
            retry_after = max(1, int(existing.reset_at - now))
            raise HTTPException(
                status_code=429,
                detail="rate limit exceeded",
                headers={"Retry-After": str(retry_after)},
            )
        existing.count += 1
