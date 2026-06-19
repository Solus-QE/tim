"""Runtime configuration loaded from environment variables.

Reads from the repo root .env (loaded by python-dotenv) so the Python
service and the Next.js app share the same DATABASE_URL etc.
"""

from __future__ import annotations

import logging
import os
from functools import lru_cache
from pathlib import Path
from urllib.parse import urlparse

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

    # ---- Alpaca ----
    # The backend driving /alpaca/import:
    #   "mock"  — deterministic synthetic trades; works with no credentials.
    #   "paper" — Alpaca paper Trading API over HTTPS (REST via httpx).
    #             Requires ALPACA_API_KEY_ID + ALPACA_API_SECRET_KEY.
    #   "live"  — Alpaca live Trading API. Pre-license we never select this;
    #             reserved. Post-license the managed path moves to the Alpaca
    #             Broker API; not built here.
    # All backends are READ-ONLY — the engine only ever GETs from Alpaca.
    alpaca_backend: str = Field(default="mock", alias="ALPACA_BACKEND")
    # Alpaca API credentials. Sent as APCA-API-KEY-ID / APCA-API-SECRET-KEY
    # headers. Optional so the mock backend works with no credentials.
    alpaca_api_key_id: str | None = Field(default=None, alias="ALPACA_API_KEY_ID")
    alpaca_api_secret_key: str | None = Field(default=None, alias="ALPACA_API_SECRET_KEY")
    # Trading API base URLs. Paper and live differ only by host.
    alpaca_paper_base_url: str = Field(
        default="https://paper-api.alpaca.markets", alias="ALPACA_PAPER_BASE_URL"
    )
    alpaca_live_base_url: str = Field(
        default="https://api.alpaca.markets", alias="ALPACA_LIVE_BASE_URL"
    )
    # Optional default account id to tag fills with for provenance. If unset we
    # use the account_number returned by GET /v2/account.
    alpaca_account: str | None = Field(default=None, alias="ALPACA_ACCOUNT")
    # Per-request timeout (seconds) for any single Alpaca REST call.
    alpaca_timeout_s: float = Field(default=10.0, alias="ALPACA_TIMEOUT_S")

    # ---- Market data (paper desk pricing) ----
    # The price oracle driving paper desk fills:
    #   "mock"   — deterministic synthetic quotes; works with no credentials.
    #   "alpaca" — real Alpaca Market Data REST quotes; reuses the Alpaca keys.
    # Market DATA only — the engine never places a broker order; fills are
    # simulated in-engine and merely *priced* from the quote.
    paper_price_source: str = Field(default="mock", alias="PAPER_PRICE_SOURCE")
    # Alpaca Market Data API base + feed (free tier: "iex" real-time, or "sip"
    # 15-min delayed). Auth reuses ALPACA_API_KEY_ID / ALPACA_API_SECRET_KEY above.
    alpaca_data_base_url: str = Field(
        default="https://data.alpaca.markets", alias="ALPACA_DATA_BASE_URL"
    )
    alpaca_data_feed: str = Field(default="iex", alias="ALPACA_DATA_FEED")
    # Mock-only: whether the simulated US market is open. True (default) keeps dev
    # frictionless; set false to exercise the "markets closed" path.
    paper_mock_market_open: bool = Field(default=True, alias="PAPER_MOCK_MARKET_OPEN")

    # ---- Paper matching engine ----
    # Randomized market-order slippage range, in basis points (1 bp = 0.01%).
    paper_slippage_min_bps: float = Field(default=1.0, alias="PAPER_SLIPPAGE_MIN_BPS")
    paper_slippage_max_bps: float = Field(default=5.0, alias="PAPER_SLIPPAGE_MAX_BPS")
    # Liquidity guardrail: the most of a symbol's real day volume one paper order
    # may absorb (0.01 = 1%).
    paper_max_volume_share: float = Field(default=0.01, alias="PAPER_MAX_VOLUME_SHARE")

    # ---- Transition B (post-license) feature gate ----
    # The single, auditable switch that will enable the real managed-SMA money
    # path (Alpaca Broker API, per-investor sub-accounts). It is OFF, and until
    # that path is actually built, turning it ON is a hard boot error (a tripwire
    # so a half-built live path can never go hot from a stray env var). Real
    # execution is gated on THIS flag, never on ALPACA_BACKEND=live — the Trading
    # API `live` path stays read-only forever. See docs/transition-to-live.md
    # "Transition B".
    licensed_live_enabled: bool = Field(default=False, alias="LICENSED_LIVE_ENABLED")

    model_config = SettingsConfigDict(
        env_file=None,  # we use dotenv ourselves above
        extra="ignore",
        case_sensitive=False,
    )


_DEV_FALLBACK_SECRET = "dev_only_replace_me"
_VALID_BACKENDS = frozenset({"mock", "paper", "live"})
_VALID_PRICE_SOURCES = frozenset({"mock", "alpaca"})
# Hosts the Alpaca HTTP client is allowed to talk to. We send the API
# key/secret as request headers, so an operator-misconfigured (or tampered)
# base URL pointed at an arbitrary host would silently exfiltrate live broker
# credentials. Pin the host to Alpaca; allow loopback for local mock servers.
_ALPACA_LOCAL_HOSTS = frozenset({"localhost", "127.0.0.1", "::1"})


def _validate_alpaca_base_url(name: str, url: str) -> None:
    """Reject an Alpaca base URL that isn't HTTPS to an alpaca.markets host.

    Defense in depth: the URL is operator-config, not request-controlled, so
    this is not remotely exploitable today — but it ensures a typo'd or
    tampered env can never ship credentials to an attacker-chosen endpoint.
    """
    parsed = urlparse(url)
    host = (parsed.hostname or "").lower()
    is_alpaca = host == "alpaca.markets" or host.endswith(".alpaca.markets")
    is_local = host in _ALPACA_LOCAL_HOSTS
    if not (is_alpaca or is_local):
        raise RuntimeError(
            f"{name}={url!r} is not allowed; the Alpaca base URL must point at an "
            "alpaca.markets host (or localhost for a local mock server). Sending "
            "API credentials to an arbitrary host is refused."
        )
    if is_alpaca and parsed.scheme != "https":
        raise RuntimeError(
            f"{name}={url!r} must use https:// — credentials are sent as request "
            "headers and must never traverse plaintext."
        )


def _is_production() -> bool:
    """True when the engine is running in a production deployment.

    We accept PYTHON_ENV / APP_ENV / ENVIRONMENT == "production" so the same
    setting works whether the operator templates it from FastAPI convention or
    Next-style convention. As a belt-and-suspenders signal we also treat the
    presence of `RENDER` as production: Render sets it automatically on every
    service, so the boot guards (default-secret refusal, CORS allow-list,
    Alpaca-creds requirement) still fire on our actual deploy target even if an
    operator forgets to set one of the explicit markers. This is a fail-closed
    addition only — it never *relaxes* the checks, and local dev / CI never set
    RENDER, so the frictionless dev path is unchanged.
    """
    for var in ("PYTHON_ENV", "APP_ENV", "ENVIRONMENT"):
        if os.environ.get(var, "").lower() == "production":
            return True
    return bool(os.environ.get("RENDER", "").strip())


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    s = Settings()  # type: ignore[call-arg]
    # Fail fast in production if the shared secret was never customised.
    # Without this guard, any caller who knew the public default value
    # could call /chain/build and /alpaca/import.
    if s.engine_shared_secret == _DEV_FALLBACK_SECRET:
        if _is_production():
            raise RuntimeError(
                "ENGINE_SHARED_SECRET must be set in production. "
                'Generate one with: python -c "import secrets; print(secrets.token_hex(32))"'
            )
        # Not detected as production, but a default secret is still a real
        # weakness if this is in fact a deployed environment whose markers were
        # not set. Warn loudly so it cannot pass silently. (Local dev / CI hit
        # this every run, hence a warning rather than a hard error.)
        logging.getLogger(__name__).warning(
            "ENGINE_SHARED_SECRET is the public dev default. This is only safe "
            "for local development. Set a real secret before deploying; the "
            "mutating engine routes are otherwise callable by anyone who knows "
            "the default."
        )

    # Validate the Alpaca backend at boot rather than lazily at first request,
    # so a typo'd ALPACA_BACKEND surfaces as a clear startup error.
    backend = s.alpaca_backend.lower().strip()
    if backend not in _VALID_BACKENDS:
        raise RuntimeError(
            f"ALPACA_BACKEND={s.alpaca_backend!r} is invalid; "
            f"expected one of: {', '.join(sorted(_VALID_BACKENDS))}."
        )
    # Pin the broker hosts at boot (both paper and live, so an import-time
    # `backend` override can't reach an unvalidated URL either).
    _validate_alpaca_base_url("ALPACA_PAPER_BASE_URL", s.alpaca_paper_base_url)
    _validate_alpaca_base_url("ALPACA_LIVE_BASE_URL", s.alpaca_live_base_url)
    # A non-mock backend with no credentials fails every import/order at request
    # time with a confusing 503. In production, fail at boot instead.
    if backend in ("paper", "live") and _is_production() and not (
        s.alpaca_api_key_id and s.alpaca_api_secret_key
    ):
        raise RuntimeError(
            f"ALPACA_BACKEND={backend} requires ALPACA_API_KEY_ID and "
            "ALPACA_API_SECRET_KEY in production."
        )

    # Validate the paper price source + pin the Alpaca data base URL at boot, same
    # as the Alpaca backend above (a typo surfaces as a clear startup error).
    price_source = s.paper_price_source.lower().strip()
    if price_source not in _VALID_PRICE_SOURCES:
        raise RuntimeError(
            f"PAPER_PRICE_SOURCE={s.paper_price_source!r} is invalid; "
            f"expected one of: {', '.join(sorted(_VALID_PRICE_SOURCES))}."
        )
    _validate_alpaca_base_url("ALPACA_DATA_BASE_URL", s.alpaca_data_base_url)
    if price_source == "alpaca" and _is_production() and not (
        s.alpaca_api_key_id and s.alpaca_api_secret_key
    ):
        raise RuntimeError(
            "PAPER_PRICE_SOURCE=alpaca requires ALPACA_API_KEY_ID and "
            "ALPACA_API_SECRET_KEY in production."
        )

    # Tripwire: the licensed live-money path (Transition B) is not implemented.
    # The flag exists so the seam is explicit and greppable, but enabling it
    # before the Broker-API path is built must hard fail, never silently no-op.
    if s.licensed_live_enabled:
        raise RuntimeError(
            "LICENSED_LIVE_ENABLED is set, but the licensed managed-SMA (Alpaca "
            "Broker API) money path is not implemented. This flag is a forward "
            "seam only; do not enable it until Transition B lands. See "
            "docs/transition-to-live.md."
        )
    return s
