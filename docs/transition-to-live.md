# tim — Transition to live trading (the post-license runbook)

Last updated: 2026-06-02.

> **Purpose.** tim is built pre-license. Everything that touches money is a
> *simulation* today. This doc is the precise, code-grounded map of what flips
> when the RIA/license question is solved — so the transition is a deliberate,
> reviewable change set, not an archaeology dig. Read
> [`regulatory.md`](regulatory.md) first: the legal gate, not the code, is the
> real blocker. **Do not lift any guardrail in here without the license/RIA
> actually in place.**

There are two distinct transitions. Keep them separate.

---

## Transition A — `mock` → real Alpaca **paper** (pre-license, config only)

This is already supported and needs **no code change**. It's how you prove the
paper-trading mechanic against a real broker before any license.

1. Generate Alpaca **paper** API keys (`app.alpaca.markets` → Paper Trading →
   API Keys). No funding, no software to install — Alpaca is a hosted REST API.
2. In root `.env`: set `ALPACA_API_KEY_ID`, `ALPACA_API_SECRET_KEY`, and flip
   `ALPACA_BACKEND=paper`.
3. Restart the engine (`pnpm dev`). Done.

What changes at runtime: `POST /paper/order` now submits a **real Alpaca paper
market order** and mirrors its actual fill price instead of the deterministic
`mark_price()` mock; trader onboarding imports the real paper account's fills.
Order placement is still **paper-only** — `live` is refused (see the gates
below). Full checklist: [`alpaca-setup.md`](alpaca-setup.md).

That's the whole of Transition A. Everything below is Transition B.

---

## Transition B — paper sim → live managed SMAs (post-license, real money)

This is the real product: each investor holds a **real sub-account (SMA)** under
the RIA umbrella, opened and traded via the **Alpaca Broker API**, and the
trader's executions are mirrored into those sub-accounts with real orders and
real money. Today's investor "mirror" is a *math simulation* (`desk × ratio`
rows in `paper_fills`), not a real account.

### What is already well-positioned (don't rebuild)

- **The engine isolates the entire broker surface.** The web app never talks to
  Alpaca directly (`apps/web/src/lib/engine.ts` is the only engine client; the
  engine is the only Alpaca client). So broker work touches **only the engine** —
  the web BFF, auth, marketplace, dashboards, and the hash chain are unaffected.
- **A backend abstraction already exists.** `AlpacaClient` Protocol + the
  `get_alpaca_client()` factory (`apps/engine/engine/alpaca/client.py`) is the
  clean seam to add a broker client beside `MockAlpacaClient` /
  `AlpacaHTTPClient`.
- **Money is `Decimal` everywhere** (Python) / `Prisma.Decimal` (TS). Real fills
  slot in without float risk. The hash chain depends on this and stays intact.
- **The verification core is broker-agnostic.** `hash_chain.py`, the `/verify`
  path, OpenTimestamps anchoring — none of it changes. A live trader's chain is
  built and anchored exactly like a paper one.
- **Live is refused by default, deliberately.** Going live is a *code* change,
  not a config flip — so it can't happen by accidentally setting an env var.

### The seams that must change (concrete, file-by-file)

1. **New broker client — `apps/engine/engine/alpaca/client.py`.**
   The Broker API is a *different* product from the Trading API used today:
   different base URL (`broker-api.alpaca.markets`), different auth (HTTP Basic
   with a broker key, not the `APCA-API-*` headers), and a different surface
   (account creation/KYC, ACH funding, **per-account** order placement at
   `POST /v1/trading/accounts/{account_id}/orders`). The existing `AlpacaClient`
   Protocol is import-only; add a **new** `AlpacaBrokerClient` (account lifecycle
   + per-sub-account trading), and extend `get_alpaca_client()` / config with a
   broker path and broker credentials. This is new code, but it is *contained to
   one file* by design.

2. **Replace simulated mirroring with real per-account orders —
   `apps/engine/engine/paper/sim.py` + `apps/engine/engine/routes/paper.py`.**
   Today `compute_order()` books each investor's fill as `trader_qty × ratio` at
   the *same* price, and the mirror's realized PnL as `trader_realized × ratio`
   (pure proportionality, no per-account FIFO). Post-license, each investor
   sub-account places its **own** real order and gets its **own** fill — so the
   exact-proportionality shortcut no longer holds (slippage and partial fills
   differ per account). This is the single biggest behavioral change: the
   `desk × ratio` invariant that `lib/paper.ts` and `lib/paper-mirror.ts` rely on
   becomes *approximate*, and per-account accounting must come from real fills,
   not derivation. Plan to introduce a real "managed order" path rather than
   bolt real fills onto the proportional sim.

3. **Real execution goes through the Broker client — behind a license flag.**
   The paper desk no longer places any broker order: market fills are simulated
   in-engine and priced from Alpaca Market Data (`apps/engine/engine/routes/paper.py` +
   `engine/marketdata/`), and Alpaca is import-only. So there is no Trading-API order
   path left to "unlock". Post-license, per-account execution lands in a new
   Alpaca **Broker API** client, gated by the explicit `licensed_live_enabled`
   flag (`engine/config.py`) — never by `ALPACA_BACKEND=live`. Keep the Trading
   API read-only forever.

4. **Real account model — `packages/db/prisma/schema.prisma` (+ the SQLAlchemy
   mirror `apps/engine/engine/db/models.py`).**
   `paper_accounts` / `paper_fills` are a simulation ledger. Real SMAs need: the
   Alpaca Broker **sub-account id**, KYC/accreditation state (Parallel Markets),
   a signed IMA reference (DocuSign), funding state, and authoritative
   positions/cash sourced from Alpaca (not FIFO-derived display numbers). Either
   new tables or a clearly-separated evolution of the paper ones — never
   overload the simulation tables with real-money state.

5. **Money movement + fee collection — net-new, fully gated.**
   There are **no** money-moving endpoints today, by design. Post-license adds
   ACH funding (Broker API) and real high-watermark performance-fee collection.
   The fee math already exists and is exercised (`engine/analytics` /
   `/mirror` high-watermark calc, `apps/engine/tests/test_fees.py`) — but it is
   **display-only** today. Wiring it to real debits is new, compliance-gated work.

### Assumptions that silently break when real fills replace the mock

The deterministic mock hides these; a real broker will surface them. Audit every
one before relying on real fills:

- **Partial fills.** The simulated desk fills the full requested qty; a real
  per-account Broker order may fill *partially* and to a *different* degree per
  account, so the proportional mirror's "scale the one desk fill" shortcut
  breaks. Re-check the math against real fills.
- **Fractional shares / min notional.** `qty × ratio` can produce sub-share
  quantities a real venue won't accept; Broker API order sizing needs rounding
  rules per account, not just `quantize(8dp)`.
- **Rejections, halts, after-hours, no-fill.** The mock always fills; real market
  orders queue off-hours and can be rejected. The route already maps these to
  409/502 for paper — make sure the *managed* path degrades per-account without
  desyncing the others.
- **Slippage and price dispersion.** `mark_price()` and the single-fill-price
  assumption disappear. Each sub-account books its own price.
- **Corporate actions** (splits, dividends) — irrelevant to the sim, real for SMAs.

### Compliance prerequisites (not code — these are the actual gate)

RIA registration or partnership; Parallel Markets accredited-KYC live; DocuSign
IMAs; counsel-reviewed forward-looking/risk disclaimers. See
[`regulatory.md`](regulatory.md). **None of the code seams above should be
touched until these land** — the guardrails (default `pending_verification`,
no money-moving endpoints, `live` refused) exist precisely so a half-built live
path can't go hot early.

---

## One-paragraph summary for whoever does this

The transition is *contained*: the web app, auth, marketplace, dashboards, and
the hash chain are broker-agnostic and don't move. The work is (1) a new
`AlpacaBrokerClient` in the engine's one Alpaca file, (2) swapping the
proportional mirror *simulation* for real per-sub-account Broker API orders in
`paper/sim.py` + `routes/paper.py`, (3) a real account/KYC/funding data model
beside the paper tables, and (4) a license-gated money-movement + fee path. The
abstractions (engine-isolated broker surface, `AlpacaClient` factory,
Decimal-everywhere, deliberate `live` refusal) were chosen so this is additive,
not a rewrite — but the exact `investor = desk × ratio` proportionality is the
one invariant that does **not** survive contact with real per-account fills.
