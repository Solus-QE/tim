# IBKR integration setup

> Phase 1 of the roadmap calls for "real IBKR sandbox integration." This
> document is the operational checklist for getting from a fresh machine to
> a live `IBKR_BACKEND=sandbox` connection. Everything in this guide is an
> external prerequisite — the integration code is already in the repo
> (`apps/engine/engine/ibkr/`) and tested against a mock backend.

---

## What's wired today

| Piece | Status |
|---|---|
| Engine `IBKRClient` Protocol + mock impl | Done, tested |
| Engine `SandboxIBKRClient` (TWS / IB Gateway via `ib_async`) | Done, gated on `ib_async` install + a running gateway |
| `POST /ibkr/import` route on the engine | Done (engine-secret auth) |
| Web `/api/trader/ibkr-preview` BFF | Done (session auth) |
| Trader onboarding form: CSV ⇄ IBKR source toggle | Done |
| Settings: `IBKR_BACKEND`, `IBKR_HOST`, `IBKR_PORT`, `IBKR_CLIENT_ID`, `IBKR_PAPER`, `IBKR_ACCOUNT` | Done |
| `mock` backend works today with no IBKR credentials | Done — try `/dashboard/trader/onboarding` |
| `sandbox` backend connects to a real (paper) IBKR account | **Needs the external steps below.** |

## Why the mock exists

We deliberately default to a deterministic synthetic backend so the rest of
the platform — chain build, /verify page, marketplace, mirror dashboard —
can be developed and demo'd without any IBKR dependency. The mock returns
trades shaped exactly like real IBKR responses (instrument, side, qty,
price, executed_at, exec_id, account), so flipping to the sandbox is purely
about wiring up the network path, not changing any application code.

---

## External steps to enable the sandbox backend

These are the only IBKR steps that *cannot* be done in code — they require
an account at Interactive Brokers and software running on the machine where
the engine runs.

### 1. Open an IBKR paper trading account (free, ~5 minutes)

1. Go to <https://www.interactivebrokers.com/en/index.php?f=46385>
2. Click "Open Account" → "Individual" → fill the basic registration.
3. Skip funding — you only need paper access.
4. Within an hour you'll get an email with paper credentials
   (account format: `DUxxxxxxx` for paper).

> No SSN / income disclosure is required for paper-only access. You're not
> opening a real brokerage account, just an IBKR user with API access.

### 2. Apply for API access (free, instant)

In Account Management → "Settings" → "API" → enable "Allow API access".
Confirm the legal disclaimer.

### 3. Install TWS or IB Gateway

Two options:

| Option | Best for | Download |
|---|---|---|
| **TWS** (Trader Workstation) | Visual debugging, looking at the same data IBKR's UI shows | <https://www.interactivebrokers.com/en/trading/tws.php> |
| **IB Gateway** | Headless server use — lighter, no GUI overhead, fewer prompts | <https://www.interactivebrokers.com/en/trading/ibgateway-stable.php> |

For the tim engine, **IB Gateway is the right choice** — it's the
headless variant designed for long-running API connections. Pick it unless
you also want to manually trade through TWS.

### 4. Sign in with paper credentials

After install, launch the app, choose **Paper Trading** mode (top-right
toggle), and sign in with the `DUxxxxxxx` credentials from step 1.

### 5. Enable the API socket

**In IB Gateway:** Configure → Settings → API → Settings.
- "Enable ActiveX and Socket Clients" → checked
- Socket port → **4002** (paper) (or 4001 for live, which we don't use)
- "Read-Only API" → checked (we never place orders)
- "Trusted IPs" → add `127.0.0.1`

**In TWS:** File → Global Configuration → API → Settings — same controls.
The default paper socket port is **7497** in TWS (vs 4002 in Gateway).

Close and reopen the app once for the API socket to come live.

### 6. Install `ib_async` in the engine

```powershell
cd apps/engine
uv add ib_async
```

This is a single Python dep — the engine's mock backend does not need it
and runs fine without.

### 7. Configure tim

In the repo root `.env`:

```bash
# Flip the backend
IBKR_BACKEND=sandbox

# Match what you set in TWS/Gateway. 4002 = Gateway paper, 7497 = TWS paper.
IBKR_HOST=127.0.0.1
IBKR_PORT=4002
IBKR_CLIENT_ID=42
IBKR_PAPER=true
# Optional: pin the account. If unset, the first managed account is used.
# IBKR_ACCOUNT=DU0000001
```

Restart the engine (`pnpm dev` again).

### 8. Verify

In a browser, sign in as a trader and go to
`/dashboard/trader/onboarding`. Switch the source toggle to **Connect
IBKR**. Click "Fetch trades." If everything is wired:

- The status block shows trade count, IBKR account ID, and date range.
- The "mock" badge is *absent* (it only shows for the mock backend).
- Publishing the profile runs the same chain build + hash + anchor flow
  that the CSV upload uses.

If you see "Could not connect to TWS/Gateway at 127.0.0.1:4002":
- Gateway / TWS isn't running, or
- API isn't enabled in its Settings, or
- The socket port doesn't match `IBKR_PORT`.

If you see "IBKR_BACKEND=sandbox requires the `ib_async` package":
- Step 6 wasn't done; run `cd apps/engine && uv add ib_async`.

---

## Operational notes

- **Read-only enforcement.** `SandboxIBKRClient` always connects with
  `readonly=True`. Even if the gateway permits trading, the API session
  cannot place orders. This is belt-and-suspenders against ever wiring
  the engine into an order path pre-license.
- **Rate limits.** IBKR throttles execution queries; we don't currently
  batch or cache. For pre-license demo / onboarding flows this is fine —
  one query per onboarded trader, every several months.
- **Multi-account users.** If a user has multiple IBKR accounts visible
  to the gateway, the engine uses (in priority): the `account_id` passed
  in the request → `IBKR_ACCOUNT` env → the first managed account
  reported by the gateway. The UI lets the user override the third path
  by typing the desired account ID.
- **Live accounts.** `IBKR_BACKEND=live` exists in the code path but is
  never selected from any UI flow pre-license. It uses the same client as
  sandbox, just connects to the live socket (4001 / 7496). Do not flip
  this until the RIA discussion lands.

## Phase 1 acceptance

Phase 1 is "verification engine + IBKR sandbox + full metrics." With the
above done, Phase 1 has shipped end-to-end:

- Verification: chain build, /verify endpoint, OpenTimestamps anchor proof
- Metrics: Sharpe, Sortino, max drawdown, monthly return, win rate
- IBKR: connect → import history → hash → publish → public profile renders
