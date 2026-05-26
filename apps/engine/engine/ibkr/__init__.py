"""IBKR integration.

The engine talks to Interactive Brokers exclusively through this package so
the rest of the codebase doesn't depend on the IBKR API shape. The factory
`get_ibkr_client()` returns either a `MockIBKRClient` (default — works with
no credentials, deterministic synthetic trades) or a `SandboxIBKRClient`
(lazy-imports `ib_async`, connects to TWS / IB Gateway running locally).

Both implementations return a `list[IBKRImportedTrade]` matching the shape
the rest of the engine already accepts (compatible with `TradeInput` in
`engine.routes.chain`). No IBKR-specific types leak out of this package.
"""

from .client import (
    IBKRBackendUnavailable,
    IBKRClient,
    IBKRConnectError,
    IBKRImportedTrade,
    IBKRImportResult,
    MockIBKRClient,
    SandboxIBKRClient,
    get_ibkr_client,
)

__all__ = [
    "IBKRBackendUnavailable",
    "IBKRClient",
    "IBKRConnectError",
    "IBKRImportResult",
    "IBKRImportedTrade",
    "MockIBKRClient",
    "SandboxIBKRClient",
    "get_ibkr_client",
]
