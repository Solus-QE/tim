"""Market-data integration for paper desk pricing.

The engine prices paper fills through this package so the rest of the codebase
doesn't depend on the data provider. `get_market_data_client()` returns either a
`MockMarketDataClient` (default — no credentials, deterministic quotes) or an
`AlpacaDataClient` (Alpaca Market Data REST over HTTPS, read-only, reuses the
Alpaca keys).

Market data only — the engine never places an order anywhere. Paper fills are
simulated in-engine and merely *priced* from a quote. No provider-specific types
leak out of this package.
"""

from .client import (
    AlpacaDataClient,
    Bar,
    MarketDataClient,
    MarketDataConnectError,
    MarketDataUnavailable,
    MarketSnapshot,
    MarketStatus,
    MockMarketDataClient,
    UnknownSymbolError,
    get_market_data_client,
)

__all__ = [
    "AlpacaDataClient",
    "Bar",
    "MarketDataClient",
    "MarketDataConnectError",
    "MarketDataUnavailable",
    "MarketSnapshot",
    "MarketStatus",
    "MockMarketDataClient",
    "UnknownSymbolError",
    "get_market_data_client",
]
