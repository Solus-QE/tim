# Alpaca integration setup

> Phase 1 of the roadmap calls for "real Alpaca paper integration." This
> document is the operational checklist for getting from a fresh machine to
> a live `ALPACA_BACKEND=paper` connection. Everything in this guide is an
> external prerequisite — the integration code is already in the repo
> (`apps/engine/engine/alpaca/`) and tested against a mock backend.

---

## What's wired today

| Piece | Status |
|---|---|
| Engine `MockAlpacaClient` (deterministic synthetic fills) | Done, tested |
| Engine `AlpacaHTTPClient` (Trading API over HTTPS via `httpx`) | Done, gated on Alpaca API keys |
| `POST /alpaca/import` route on the engine | Done (engine-secret auth) |
| Web `/api/trader/alpaca-preview` BFF | Done (session auth) |
| Trader onboarding form: Alpaca-only (no CSV) | Done |
| Settings: `ALPACA_BACKEND`, `ALPACA_API_KEY_ID`, `ALPACA_API_SECRET_KEY`, `ALPACA_PAPER_BASE_URL`, `ALPACA_LIVE_BASE_URL`, `ALPACA_ACCOUNT`, `ALPACA_TIMEOUT_S` | Done |
| `mock` backend works today with no Alpaca credentials | Done — try `/dashboard/trader/onboarding` |
| `paper` backend connects to a real Alpaca paper account | **Needs the external steps below.** |

## Why the mock exists

We deliberately default to a deterministic synthetic backend so the rest of
the platform — chain build, /verify page, marketplace, mirror dashboard —
can be developed and demo'd without any Alpaca dependency. The mock returns
trades shaped exactly like real Alpaca fills (symbol, side, qty, price,
executed_at, exec_id, account), so flipping to the paper backend is purely
about supplying credentials, not changing any application code.

---

## External steps to enable the paper backend

Alpaca is a hosted REST API. There is **no software to install, no broker
gateway or desktop terminal, and no socket or port to open** — the engine
talks to Alpaca over HTTPS. The only setup is generating API keys in the
Alpaca dashboard.

### 1. Create a free Alpaca account (~2 minutes)

1. Go to <https://alpaca.markets>.
2. Sign up. No funding is required to use paper trading.

### 2. Switch to Paper Trading

In the Alpaca dashboard, toggle to **Paper Trading** (the dashboard has a
live/paper switch). Paper keys only work against the paper base URL, so this
keeps you safely off any live surface.

### 3. Generate an API Key ID + Secret Key (Paper)

In the Paper Trading view, generate API keys. You'll get an **API Key ID** and
a **Secret Key**. Copy the secret immediately — Alpaca shows it once.

> The key pair identifies exactly one account: a paper key maps to one paper
> account. There is no separate account ID to wire up for single-account use.

### 4. Configure tim

In the repo root `.env`:

```bash
# Flip the backend
ALPACA_BACKEND=paper

# Paper Trading API credentials from step 3
ALPACA_API_KEY_ID=PK...your_key_id...
ALPACA_API_SECRET_KEY=...your_secret_key...

# Defaults are fine; shown for completeness:
# ALPACA_PAPER_BASE_URL=https://paper-api.alpaca.markets
# Optional: informational account override. Usually unset.
# ALPACA_ACCOUNT=
```

### 5. Restart the engine

Restart the engine (`pnpm dev` again) so it picks up the new env.

### 6. Verify

In a browser, sign in as a trader and go to
`/dashboard/trader/onboarding`. Click "Fetch trades." If everything is wired:

- The status block shows trade count, Alpaca account ID, and date range.
- The "mock" badge is *absent* (it only shows for the mock backend).
- Publishing the profile runs the chain build + hash + anchor flow on
  the fetched executions.

If the fetch fails, check that `ALPACA_API_KEY_ID` / `ALPACA_API_SECRET_KEY`
are the **paper** keys (not live) and that `ALPACA_BACKEND=paper`.

---

## Operational notes

- **Import is read-only.** The trade-import path only issues `GET /v2/account`
  (account provenance) and `GET /v2/account/activities/FILL` (executions).
  Authentication uses the `APCA-API-KEY-ID` and `APCA-API-SECRET-KEY` headers.
- **The one write: paper order placement.** The paper-trading simulation
  (`POST /paper/order`) places a real Alpaca *paper* market order via
  `place_paper_order` (POST /v2/orders, then polls GET /v2/orders/{id} for the
  fill) and mirrors its actual fill price into investor paper accounts. This
  needs **trade** permission on the paper keys, and requires
  `ALPACA_ORDER_FILL_WAIT_S` worth of patience during market hours (off-hours a
  market order stays queued and the call returns a clear "did not fill" error).
  It is hard-gated to the paper backend — `live` refuses outright, so the live
  path stays read-only. The default `ALPACA_BACKEND=mock` places no orders at
  all (deterministic in-engine fills), so paper trading works with zero setup.
- **Rate limits.** Alpaca's Trading API allows roughly 200 requests/minute
  per account. We don't batch or cache execution queries; for pre-license
  demo / onboarding flows this is fine — one query per onboarded trader,
  every several months.
- **One key pair, one account.** The API key pair identifies exactly one
  account (a paper key = one paper account). If you need a different account,
  generate keys from that account's dashboard.
- **Live accounts.** `ALPACA_BACKEND=live` exists in the code path but is
  never selected from any UI flow pre-license. It uses the same client as
  paper, just pointed at the live base URL
  (`https://api.alpaca.markets`, configurable via `ALPACA_LIVE_BASE_URL`). Do
  not flip this until the RIA discussion lands.

## Post-license: the Alpaca Broker API

The pre-license integration above reads a single trader's verified history
from *their* Alpaca account (Trading API, read-only). The managed-SMA model —
opening and managing investor sub-accounts under the RIA and mirroring trades
into them — uses a different Alpaca product, the **Alpaca Broker API**, with
separate credentials. That is the documented post-license / `live` direction.
**It is not built yet** and is intentionally out of scope pre-license: no real
money moves and no allocations execute until licensure lands. The precise,
file-by-file map of what changes for that switch — and which assumptions break
when real fills replace the mock — is [transition-to-live.md](transition-to-live.md).

## Phase 1 acceptance

Phase 1 is "verification engine + Alpaca paper + full metrics." With the
above done, Phase 1 has shipped end-to-end:

- Verification: chain build, /verify endpoint, OpenTimestamps anchor proof
- Metrics: Sharpe, Sortino, max drawdown, monthly return, win rate
- Alpaca: connect → import history → hash → publish → public profile renders
