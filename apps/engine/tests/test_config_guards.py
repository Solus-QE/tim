"""Tests for the production-mode guards in engine.config.

The engine has exactly one secret that gates mutating endpoints: the engine
shared secret. If it's unset in production, the unset case must fail fast
at boot rather than silently fall back to a known public value. This test
proves that contract holds.

We intentionally pass through both PYTHON_ENV and APP_ENV — the engine config
accepts either, so tests cover both knobs.
"""

from __future__ import annotations

import pytest

from engine import config as engine_config


def _clear_cache() -> None:
    """The settings loader is lru_cache'd; reset it between tests so the env
    we just set is actually consulted."""
    engine_config.get_settings.cache_clear()


def test_fallback_secret_allowed_in_dev(monkeypatch: pytest.MonkeyPatch) -> None:
    """Default dev env: no PYTHON_ENV set, no secret set — fallback wins,
    no exception. This is the path every developer runs."""
    monkeypatch.delenv("PYTHON_ENV", raising=False)
    monkeypatch.delenv("APP_ENV", raising=False)
    monkeypatch.delenv("ENVIRONMENT", raising=False)
    monkeypatch.delenv("ENGINE_SHARED_SECRET", raising=False)
    _clear_cache()

    settings = engine_config.get_settings()
    assert settings.engine_shared_secret == engine_config._DEV_FALLBACK_SECRET


def test_fallback_secret_in_production_raises_PYTHON_ENV(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Production with the dev fallback secret must refuse to boot."""
    monkeypatch.setenv("PYTHON_ENV", "production")
    monkeypatch.delenv("ENGINE_SHARED_SECRET", raising=False)
    _clear_cache()

    with pytest.raises(RuntimeError, match="ENGINE_SHARED_SECRET must be set"):
        engine_config.get_settings()


def test_fallback_secret_in_production_raises_APP_ENV(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """APP_ENV is the alternative knob for the same constraint."""
    monkeypatch.delenv("PYTHON_ENV", raising=False)
    monkeypatch.setenv("APP_ENV", "production")
    monkeypatch.delenv("ENGINE_SHARED_SECRET", raising=False)
    _clear_cache()

    with pytest.raises(RuntimeError, match="ENGINE_SHARED_SECRET must be set"):
        engine_config.get_settings()


def test_real_secret_in_production_works(monkeypatch: pytest.MonkeyPatch) -> None:
    """The guard must not block production boot when a real secret IS set."""
    monkeypatch.setenv("PYTHON_ENV", "production")
    monkeypatch.setenv(
        "ENGINE_SHARED_SECRET", "real_secret_value_abcdef0123456789"
    )
    _clear_cache()

    settings = engine_config.get_settings()
    assert settings.engine_shared_secret == "real_secret_value_abcdef0123456789"


def test_production_detection_is_case_insensitive(monkeypatch: pytest.MonkeyPatch) -> None:
    """Operators might template PRODUCTION uppercase or Production titlecase
    — the production-mode check normalises with .lower()."""
    for value in ("production", "PRODUCTION", "Production"):
        monkeypatch.setenv("PYTHON_ENV", value)
        monkeypatch.delenv("ENGINE_SHARED_SECRET", raising=False)
        _clear_cache()
        with pytest.raises(RuntimeError):
            engine_config.get_settings()


def test_staging_env_does_not_trigger_guard(monkeypatch: pytest.MonkeyPatch) -> None:
    """Only literal 'production' triggers the guard. Staging / preview / dev
    keep the fallback so non-prod environments stay frictionless."""
    monkeypatch.setenv("PYTHON_ENV", "staging")
    monkeypatch.delenv("ENGINE_SHARED_SECRET", raising=False)
    _clear_cache()

    # No exception.
    settings = engine_config.get_settings()
    assert settings.engine_shared_secret == engine_config._DEV_FALLBACK_SECRET


# -----------------------------------------------------------------------------
# Transition B tripwire — the real-money feature gate.
#
# LICENSED_LIVE_ENABLED is the single, auditable switch that will one day turn
# on the managed-SMA money path (Alpaca Broker API, per-investor sub-accounts).
# Pre-license that path does not exist, so the flag must be a *tripwire*: OFF by
# default, and a HARD boot error the moment it's set — in any environment, not
# just production. The whole point is that a half-built live path can never go
# hot from a stray env var. These tests lock that contract so the eventual
# "transition to real money" is a deliberate, reviewed change and not an
# accident. See docs/transition-to-live.md.
# -----------------------------------------------------------------------------


def test_licensed_live_off_by_default(monkeypatch: pytest.MonkeyPatch) -> None:
    """The default must be OFF — nobody opts into real money implicitly."""
    monkeypatch.delenv("LICENSED_LIVE_ENABLED", raising=False)
    _clear_cache()

    settings = engine_config.get_settings()
    assert settings.licensed_live_enabled is False


def test_licensed_live_enabled_hard_fails_at_boot(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Setting the flag before Transition B is built must refuse to boot, with a
    message that points at the runbook — not silently no-op into a fake-live
    state."""
    monkeypatch.setenv("LICENSED_LIVE_ENABLED", "1")
    _clear_cache()

    with pytest.raises(RuntimeError, match="LICENSED_LIVE_ENABLED"):
        engine_config.get_settings()


def test_licensed_live_tripwire_fires_outside_production(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Unlike the shared-secret guard, this tripwire is environment-independent:
    a developer flipping it in dev must also hit the wall, so the gap between
    'flag exists' and 'path is built' can't be crossed casually."""
    monkeypatch.delenv("PYTHON_ENV", raising=False)
    monkeypatch.delenv("APP_ENV", raising=False)
    monkeypatch.delenv("ENVIRONMENT", raising=False)
    monkeypatch.setenv("LICENSED_LIVE_ENABLED", "true")
    _clear_cache()

    with pytest.raises(RuntimeError, match="not implemented"):
        engine_config.get_settings()


# -----------------------------------------------------------------------------
# ALPACA_BACKEND boot validation — a typo'd or money-ish backend must surface
# at startup, not as a confusing 503 mid-request.
# -----------------------------------------------------------------------------


def test_invalid_alpaca_backend_raises_at_boot(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("ALPACA_BACKEND", "bogus")
    _clear_cache()

    with pytest.raises(RuntimeError, match="ALPACA_BACKEND"):
        engine_config.get_settings()


def test_paper_backend_in_production_requires_credentials(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """A non-mock backend with no credentials would fail every request with a
    503; in production we fail at boot instead so it's caught on deploy."""
    monkeypatch.setenv("PYTHON_ENV", "production")
    monkeypatch.setenv("ENGINE_SHARED_SECRET", "real_secret_value_abcdef0123456789")
    monkeypatch.setenv("ALPACA_BACKEND", "paper")
    monkeypatch.delenv("ALPACA_API_KEY_ID", raising=False)
    monkeypatch.delenv("ALPACA_API_SECRET_KEY", raising=False)
    _clear_cache()

    with pytest.raises(RuntimeError, match="ALPACA_API_KEY_ID"):
        engine_config.get_settings()


from collections.abc import Iterator


@pytest.fixture(autouse=True)
def _restore_settings_cache() -> Iterator[None]:
    """After every test, clear the cache and force a clean reload so the next
    test sees pristine state regardless of what we monkey-patched."""
    yield
    _clear_cache()
