"""FastAPI app entrypoint.

The engine exposes a small HTTP surface. The Next.js app and (optionally)
third-party verifiers call it. We do NOT expose mutating endpoints from
this service without an internal-shared-secret header; verification is
read-only and public.
"""

from __future__ import annotations

import os

import uvicorn
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from starlette.responses import JSONResponse

from engine import __version__
from engine.config import get_settings
from engine.routes import alpaca, chain, health, mirror, paper, stress, verification

# Upper bound on the JSON body the engine will accept. The chain-build path
# can legitimately receive a few MB (thousands of trades * ~200 bytes each),
# so we set the cap at 8 MB — comfortably above the legitimate ceiling and
# well below anything that would let an unauthenticated caller exhaust
# memory by streaming a giant payload. Authenticated mutating routes still
# enforce their own per-field limits via Pydantic.
_MAX_BODY_BYTES = 8 * 1024 * 1024


def _is_production() -> bool:
    """Same convention as engine.config._is_production (incl. the Render signal)."""
    for var in ("PYTHON_ENV", "APP_ENV", "ENVIRONMENT"):
        if os.environ.get(var, "").lower() == "production":
            return True
    return bool(os.environ.get("RENDER", "").strip())


def _allowed_origins() -> list[str]:
    """Build the CORS allow-list from env (comma-separated).

    Production deploys MUST set `ENGINE_ALLOWED_ORIGINS` to the public web
    origin so a cross-origin browser cannot use the engine as a confused
    deputy. We fail closed if it's unset in production rather than allowing
    a stale `localhost:3000` default to leak into a real deploy.

    Dev / preview without the env still defaults to localhost-only — there's
    no production-safety concern there and the friction of setting the env
    in every dev shell would push folks to bypass it.
    """
    raw = os.environ.get("ENGINE_ALLOWED_ORIGINS", "").strip()
    if raw:
        return [o.strip() for o in raw.split(",") if o.strip()]
    if _is_production():
        raise RuntimeError(
            "ENGINE_ALLOWED_ORIGINS must be set in production. "
            "Comma-separated list of web origins, e.g. https://tim.example.com"
        )
    app_url = os.environ.get("NEXT_PUBLIC_APP_URL", "").strip().rstrip("/")
    if app_url:
        return [app_url]
    return ["http://localhost:3000"]


def create_app() -> FastAPI:
    app = FastAPI(
        title="tim engine",
        version=__version__,
        description="Trade verification, Alpaca integration, and analytics.",
    )

    @app.middleware("http")
    async def limit_body_size(request: Request, call_next):  # type: ignore[no-untyped-def]
        """Refuse oversized request bodies before the route handler runs.

        Starlette streams the body lazily, so a Pydantic field cap on its
        own doesn't prevent an attacker from buffering an unbounded body
        in memory while we're still trying to parse the first few fields.
        We reject early when the caller declared a giant Content-Length
        and clamp parsing later if they tried to omit it.
        """
        # Reject anything that advertises a body bigger than the cap. We do
        # NOT enforce the cap when Content-Length is absent (e.g. chunked
        # uploads from legitimate proxies) — that case is bounded by the
        # downstream Pydantic / list-length checks in the route handlers.
        content_length = request.headers.get("content-length")
        if content_length is not None:
            try:
                declared = int(content_length)
            except ValueError:
                return JSONResponse(
                    {"detail": "invalid Content-Length"}, status_code=400
                )
            if declared < 0 or declared > _MAX_BODY_BYTES:
                return JSONResponse(
                    {"detail": "request body too large"},
                    status_code=413,
                )
        return await call_next(request)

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
    app.include_router(alpaca.router)
    app.include_router(stress.router)
    app.include_router(paper.router)

    return app


app = create_app()


def run() -> None:
    """Console-script entrypoint."""
    # Load the shared .env before reading runtime overrides like ENGINE_PORT.
    get_settings()

    host = os.environ.get("ENGINE_HOST", "127.0.0.1")
    port = int(os.environ.get("ENGINE_PORT", "8000"))
    reload_enabled = os.environ.get("ENGINE_RELOAD", "true").lower() in {
        "1",
        "true",
        "yes",
        "on",
    }

    uvicorn.run("engine.main:app", host=host, port=port, reload=reload_enabled)


if __name__ == "__main__":
    run()
