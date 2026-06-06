# syntax=docker/dockerfile:1
# =============================================================================
# FastAPI engine — production image.
#
# Build from the REPO ROOT (keeps one build context for the whole monorepo):
#   docker build -f apps/engine/Dockerfile -t tim-engine .
#
# Deploy this as a PRIVATE service (no public URL). Only the web app calls it,
# over the platform's internal network; mutations are additionally gated by
# ENGINE_SHARED_SECRET. The engine reads all config from environment variables
# (engine/config.py); it tolerates a missing root .env in the container.
# =============================================================================

FROM python:3.12-slim AS base
# uv: fast, reproducible Python installs (pinned by uv.lock).
COPY --from=ghcr.io/astral-sh/uv:latest /uv /uvx /bin/
ENV UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    UV_PYTHON_DOWNLOADS=never \
    PYTHONUNBUFFERED=1
RUN apt-get update -y \
  && apt-get install -y --no-install-recommends ca-certificates \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /app/apps/engine

# ---- Install dependencies first (cached unless the lockfile changes) ----
COPY apps/engine/pyproject.toml apps/engine/uv.lock ./
RUN --mount=type=cache,target=/root/.cache/uv \
    uv sync --frozen --no-install-project --no-dev

# ---- App source ----
COPY apps/engine ./
RUN --mount=type=cache,target=/root/.cache/uv \
    uv sync --frozen --no-dev

# Run as an unprivileged user.
RUN groupadd --system --gid 1001 engine \
  && useradd --system --uid 1001 --gid engine engine \
  && chown -R engine:engine /app
USER engine

ENV PATH="/app/apps/engine/.venv/bin:$PATH" \
    ENGINE_HOST=0.0.0.0 \
    ENGINE_PORT=8000 \
    ENGINE_RELOAD=false
EXPOSE 8000
# Start uvicorn via the app's own entrypoint (binds ENGINE_HOST:ENGINE_PORT).
CMD ["python", "-m", "engine.main"]
