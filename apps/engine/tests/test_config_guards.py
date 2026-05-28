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


from collections.abc import Iterator


@pytest.fixture(autouse=True)
def _restore_settings_cache() -> Iterator[None]:
    """After every test, clear the cache and force a clean reload so the next
    test sees pristine state regardless of what we monkey-patched."""
    yield
    _clear_cache()
