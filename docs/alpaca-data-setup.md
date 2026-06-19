# Alpaca Market Data setup (paper desk pricing)

The paper-trading desk prices its market/limit fills from a real-time-ish quote.
By default that quote comes from a **deterministic mock** (zero setup); flip
`PAPER_PRICE_SOURCE=alpaca` to price from the **Alpaca Market Data API**.

This is **market data only** — the engine never places, amends, or cancels an
order anywhere. Every paper fill is simulated in-engine and merely *priced* from
a quote. (Contrast Alpaca's *Trading API*, which we use read-only to **import** a
trader's real execution history behind the verified hash chain — see
[`alpaca-setup.md`](alpaca-setup.md). Same account, two different APIs.)

## Why this exists

A trader's paper desk needs a believable current price to fill market orders
(plus slippage), to decide when resting limit orders trigger, and to mark open
positions for real-time PnL. Alpaca's Market Data API supplies that. The mock is
good enough for demos and tests; `alpaca` makes the desk track the real tape.

## The mock backend (default, no setup)

`PAPER_PRICE_SOURCE=mock` works with no credentials and no network. Prices are a
deterministic function of `(symbol, 30-second bucket)` so they drift slowly over
time (a resting limit can cross on a later sweep) and are reproducible across
processes and tests. Day volume is a large deterministic value so the liquidity
guardrail behaves. The mock market is "open" by default; set
`PAPER_MOCK_MARKET_OPEN=false` to exercise the "markets closed" path.

## Switching to live Alpaca data

You already have the keys — the Data API **reuses your Trading API credentials**
(`ALPACA_API_KEY_ID` / `ALPACA_API_SECRET_KEY`). In the root `.env`:

```
PAPER_PRICE_SOURCE=alpaca
# (ALPACA_API_KEY_ID / ALPACA_API_SECRET_KEY are already set for import)
```

Restart the engine. Market orders now fill only during real US market hours
(off-hours → a clear "markets closed" error; place a limit order to rest), and
your Alpaca dashboard will show the data calls.

### Free-tier limits we respect
- **REST only, not websockets.** 15-minute delayed data is fine for a paper sim,
  so we don't open any of the (limited) websocket connections.
- **200 requests/minute.** We use **batch snapshot** calls (one request for many
  symbols) and cache the market clock for ~30s, so normal use stays far under the
  cap.
- **Feed.** `ALPACA_DATA_FEED` (default `iex`, real-time IEX on the free tier).
  Set `sip` if your plan includes consolidated SIP (free SIP is ~15-min delayed,
  which is fine here).

## Endpoints used (read-only GET)

`engine/marketdata/client.py` (`AlpacaDataClient`), authenticated with the
`APCA-API-KEY-ID` / `APCA-API-SECRET-KEY` headers:

| Purpose | Endpoint |
|---|---|
| Price + day volume + prev close (batch) | `GET https://data.alpaca.markets/v2/stocks/snapshots?symbols=A,B&feed=iex` |
| Market open/closed | `GET https://paper-api.alpaca.markets/v2/clock` |

Snapshots are camelCase (`latestTrade.p`, `dailyBar.{o,h,l,c,v}`,
`prevDailyBar.c`). The parsers (`_parse_snapshot_obj`, `_parse_snapshots`,
`_parse_clock`) are defensive and pure, unit-tested in
`apps/engine/tests/test_marketdata_client.py`. Price falls back last-trade →
minute-bar close → daily-bar close → quote midpoint.

## Matching-engine knobs

`engine/paper/matching.py` reads, with defaults:

| Env | Default | Meaning |
|---|---|---|
| `PAPER_SLIPPAGE_MIN_BPS` | `1` | Min market-order slippage (1 bp = 0.01%). |
| `PAPER_SLIPPAGE_MAX_BPS` | `5` | Max market-order slippage (0.05%). |
| `PAPER_MAX_VOLUME_SHARE` | `0.01` | Max share of a symbol's day volume one order may absorb. |

## Limit orders + the sweep worker

A limit order rests as `pending` and is filled by the **sweep**: the web route
`POST /api/paper/sweep` asks the engine which resting limits trigger at live
quotes and persists the fills under a per-desk lock. Run it on a cron / interval
(or wire it to Inngest later):

```
pnpm paper:sweep
# dev loop:
while true; do pnpm paper:sweep; sleep 30; done
```

The sweep route is server-to-server and authenticated by `CRON_SECRET` (set it in
production; dev falls back to a public default — see `apps/web/src/lib/cron.ts`).

## Pre-license posture

Everything here is **paper**: no money moves, fills are simulated, and the desk's
simulated performance is labeled and never conflated with the verified
(real-broker-import) track record. The market-data dependency is read-only.
