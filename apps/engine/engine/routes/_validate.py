"""Shared request-validation helpers for engine routes.

The web BFF validates every trader slug against `^[a-z0-9-]+$` before it ever
reaches the engine (see `apps/web/src/lib` route guards + the per-route Zod
schemas, and `docs/security.md`: "Slug regex `^[a-z0-9-]+$` on every route
taking a `traderSlug`"). The engine's public routes are reachable directly if
the port is exposed, so they must independently enforce the same shape rather
than trust the caller.

Parameterised SQLAlchemy already makes a slug injection-safe, so this is
defense-in-depth: it rejects malformed input early (a uniform 400) instead of
letting an obviously-invalid slug fan out into a DB lookup that can only ever
404. Behaviour-preserving for every legitimate slug, which is `^[a-z0-9-]+$`
by construction on the web side.
"""

from __future__ import annotations

import re

from fastapi import HTTPException

# Mirrors the web BFF's slug regex exactly. Length is bounded separately by the
# callers (the publicSlug DB column is 80 chars); this only constrains charset
# and non-emptiness so the two checks compose.
_SLUG_RE = re.compile(r"^[a-z0-9-]+$")

# The publicSlug column is String(80); keep the engine's own bound aligned so a
# multi-megabyte slug can never reach Postgres even on routes that call this
# before their own length guard.
_MAX_SLUG_LEN = 80


def validate_trader_slug(slug: str) -> str:
    """Return `slug` unchanged if it is a well-formed trader slug, else 400.

    Well-formed = non-empty, <= 80 chars, and matching `^[a-z0-9-]+$`. Raises
    HTTPException(400) on anything else so callers can use it inline:

        slug = validate_trader_slug(body.trader_slug)
    """
    if not slug or len(slug) > _MAX_SLUG_LEN or not _SLUG_RE.match(slug):
        raise HTTPException(status_code=400, detail="malformed trader slug")
    return slug
