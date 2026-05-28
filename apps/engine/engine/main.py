"""FastAPI app entrypoint.

The engine exposes a small HTTP surface. The Next.js app and (optionally)
third-party verifiers call it. We do NOT expose mutating endpoints from
this service without an internal-shared-secret header; verification is
read-only and public.
"""

from __future__ import annotations

import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from engine import __version__
from engine.routes import chain, health, ibkr, mirror, stress, verification


def _allowed_origins() -> list[str]:
    """Build the CORS allow-list from env (comma-separated) with a sensible dev default.

    Production deploys MUST set `ENGINE_ALLOWED_ORIGINS` to the public web
    origin so a cross-origin browser cannot use the engine as a confused
    deputy. Empty / unset falls back to localhost-only.
    """
    raw = os.environ.get("ENGINE_ALLOWED_ORIGINS", "").strip()
    if not raw:
        return ["http://localhost:3000"]
    return [o.strip() for o in raw.split(",") if o.strip()]


def create_app() -> FastAPI:
    app = FastAPI(
        title="tim engine",
        version=__version__,
        description="Trade verification, IBKR integration, and analytics.",
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=_allowed_origins(),
        # Read-only public endpoints + mutating engine endpoints behind a
        # shared secret. No credentialed cookies cross this boundary.
        allow_credentials=False,
        allow_methods=["GET", "POST"],
        allow_headers=["Accept", "Authorization", "Content-Type"],
        max_age=600,
    )

    app.include_router(health.router)
    app.include_router(verification.router)
    app.include_router(chain.router)
    app.include_router(mirror.router)
    app.include_router(ibkr.router)
    app.include_router(stress.router)

    return app


app = create_app()


def run() -> None:
    """Console-script entrypoint."""
    import uvicorn

    uvicorn.run("engine.main:app", host="127.0.0.1", port=8000, reload=True)
