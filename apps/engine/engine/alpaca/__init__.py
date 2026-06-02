"""Alpaca integration.

The engine talks to Alpaca exclusively through this package so the rest of
the codebase doesn't depend on the Alpaca API shape. The factory
`get_alpaca_client()` returns either a `MockAlpacaClient` (default — works
with no credentials, deterministic synthetic trades) or an `AlpacaHTTPClient`
(paper or live; REST over HTTPS via `httpx`, read-only).

Both implementations return an `AlpacaImportResult` (trades + provenance)
whose trades match the shape the rest of the engine already accepts
(compatible with `TradeInput` in `engine.routes.chain`). No Alpaca-specific
types leak out of this package.
"""

from .client import (
    AlpacaBackendUnavailable,
    AlpacaClient,
    AlpacaConnectError,
    AlpacaHTTPClient,
    AlpacaImportedTrade,
    AlpacaImportResult,
    AlpacaOrderError,
    AlpacaOrderFill,
    MockAlpacaClient,
    get_alpaca_client,
)

__all__ = [
    "AlpacaBackendUnavailable",
    "AlpacaClient",
    "AlpacaConnectError",
    "AlpacaHTTPClient",
    "AlpacaImportResult",
    "AlpacaImportedTrade",
    "AlpacaOrderError",
    "AlpacaOrderFill",
    "MockAlpacaClient",
    "get_alpaca_client",
]
