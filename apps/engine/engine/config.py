"""Runtime configuration loaded from environment variables.

Reads from the repo root .env (loaded by python-dotenv) so the Python
service and the Next.js app share the same DATABASE_URL etc.
"""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from dotenv import load_dotenv
from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

# Repo root: apps/engine/engine/config.py -> apps/engine/engine -> apps/engine -> apps -> ROOT
REPO_ROOT = Path(__file__).resolve().parents[3]
ENV_FILE = REPO_ROOT / ".env"

# Load the shared root .env if present. Service-specific overrides can live in
# apps/engine/.env (loaded second so it wins on conflict).
load_dotenv(ENV_FILE, override=False)
load_dotenv(Path(__file__).resolve().parents[2] / ".env", override=True)


class Settings(BaseSettings):
    """Process-wide settings. Instantiated once via get_settings()."""

    database_url: str = Field(
        default="postgresql://tim:tim@localhost:5432/tim",
        alias="DATABASE_URL",
    )
    engine_shared_secret: str = Field(
        default="dev_only_replace_me",
        alias="ENGINE_SHARED_SECRET",
    )
    ots_anchoring_enabled: bool = Field(
        default=False,
        alias="OTS_ANCHORING_ENABLED",
    )
    # Comma-separated list of OpenTimestamps Bitcoin calendar servers to submit
    # roots to. Submitting to several means the anchor survives any one calendar
    # disappearing. Only consulted when ots_anchoring_enabled is true.
    ots_calendar_urls: str = Field(
        default=(
            "https://alice.btc.calendar.opentimestamps.org,"
            "https://bob.btc.calendar.opentimestamps.org,"
            "https://finney.calendar.eternitywall.com"
        ),
        alias="OTS_CALENDAR_URLS",
    )
    # Per-request timeout (seconds) for any single calendar submit/upgrade call.
    ots_submit_timeout_s: float = Field(default=10.0, alias="OTS_SUBMIT_TIMEOUT_S")

    # ---- IBKR ----
    # The backend driving /ibkr/import:
    #   "mock"    — deterministic synthetic trades; works with no credentials.
    #   "sandbox" — connects to TWS / IB Gateway on (ibkr_host:ibkr_port).
    #               Requires `ib_async` installed and TWS/Gateway running locally
    #               with API enabled.
    #   "live"    — same as sandbox but against a live (funded) IBKR account.
    #               Pre-license we never select this; reserved.
    ibkr_backend: str = Field(default="mock", alias="IBKR_BACKEND")
    ibkr_host: str = Field(default="127.0.0.1", alias="IBKR_HOST")
    # Defaults: 7497 = TWS paper, 7496 = TWS live, 4002 = Gateway paper, 4001 = Gateway live.
    ibkr_port: int = Field(default=4002, alias="IBKR_PORT")
    ibkr_client_id: int = Field(default=42, alias="IBKR_CLIENT_ID")
    ibkr_paper: bool = Field(default=True, alias="IBKR_PAPER")
    # Optional default account ID to pull executions for. If unset, the sandbox
    # client uses the first managed account returned by the gateway.
    ibkr_account: str | None = Field(default=None, alias="IBKR_ACCOUNT")
    # Connection timeout in seconds for any single TWS/Gateway call.
    ibkr_timeout_s: float = Field(default=10.0, alias="IBKR_TIMEOUT_S")
    # Legacy / Client Portal Gateway path (not used by the TWS-API client; kept
    # for future REST-based integration).
    ibkr_gateway_url: str | None = Field(default=None, alias="IBKR_GATEWAY_URL")

    model_config = SettingsConfigDict(
        env_file=None,  # we use dotenv ourselves above
        extra="ignore",
        case_sensitive=False,
    )


_DEV_FALLBACK_SECRET = "dev_only_replace_me"


def _is_production() -> bool:
    """True when the engine is running in a production deployment.

    We accept either PYTHON_ENV=production or APP_ENV=production so the
    same setting works whether the operator templates it from FastAPI
    convention or Next-style convention.
    """
    import os

    for var in ("PYTHON_ENV", "APP_ENV", "ENVIRONMENT"):
        if os.environ.get(var, "").lower() == "production":
            return True
    return False


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    s = Settings()  # type: ignore[call-arg]
    # Fail fast in production if the shared secret was never customised.
    # Without this guard, any caller who knew the public default value
    # could call /chain/build and /ibkr/import.
    if s.engine_shared_secret == _DEV_FALLBACK_SECRET and _is_production():
        raise RuntimeError(
            "ENGINE_SHARED_SECRET must be set in production. "
            'Generate one with: python -c "import secrets; print(secrets.token_hex(32))"'
        )
    return s
