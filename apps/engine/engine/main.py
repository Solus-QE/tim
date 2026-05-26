"""FastAPI app entrypoint.

The engine exposes a small HTTP surface. The Next.js app and (optionally)
third-party verifiers call it. We do NOT expose mutating endpoints from
this service without an internal-shared-secret header; verification is
read-only and public.
"""

from __future__ import annotations

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from engine import __version__
from engine.routes import chain, health, ibkr, mirror, verification


def create_app() -> FastAPI:
    app = FastAPI(
        title="tim engine",
        version=__version__,
        description="Trade verification, IBKR integration, and analytics.",
    )

    # The Next.js app is the primary caller. CORS is permissive in dev;
    # production overrides this via env (Phase 1).
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["http://localhost:3000"],
        allow_methods=["GET", "POST"],
        allow_headers=["*"],
    )

    app.include_router(health.router)
    app.include_router(verification.router)
    app.include_router(chain.router)
    app.include_router(mirror.router)
    app.include_router(ibkr.router)

    return app


app = create_app()


def run() -> None:
    """Console-script entrypoint."""
    import uvicorn

    uvicorn.run("engine.main:app", host="127.0.0.1", port=8000, reload=True)
