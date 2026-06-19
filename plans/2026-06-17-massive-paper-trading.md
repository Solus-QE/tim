# Plan: Rebuild paper trading on Massive.com (self-directed trader desks + live investor tracking)

## Context & product framing

The app connects **investors** with **traders**: traders earn profit on capital,
investors supply capital and **track how their allocated money is performing**.
Pre-license, **paper trading is the MVP** that demonstrates this loop and onboards
investors (and early traders).

Today's paper system already models that loop — a trader **desk** (kind=trader)
where orders are placed, and investor **mirror** accounts (kind=investor) that
receive proportionally-scaled fills (`investor = desk x ratio`). The problem is the
**execution layer**: desk orders fill via either a deterministic mock mark or a
**real Alpaca paper order**, and Alpaca allows only **one** paper account per key —
so it can't give every trader their own desk.

## Decision (you delegated the design)

**Keep the desk/mirror model** (it *is* the investor-tracks-capital product loop)
and **rebuild the execution/pricing layer on Massive.com** as an in-house matching
engine, so every trader gets a desk with no Alpaca ceiling.

- **Trader = self-directed desk (traders only).** Places **market** and **limit**
  orders priced by **Massive** real quotes through a matching engine: market fills
  at the live quote + randomized 1-5bps slippage; limits rest as `pending` and a
  **sweep worker** fills them against live quotes; a **liquidity guardrail** caps
  order qty at a share of real day volume.
- **Investor = allocation/mirror account.** Allocates paper capital to a trader,
  receives the same proportionally-scaled fills, and **tracks the money live** —
  open positions marked at current Massive quotes (real-time unrealized PnL).
- **Removed:** the Alpaca paper **order-placement** path (`place_paper_order` and
  its plumbing — the 1-account culprit) and the mock-only price oracle. **Kept:**
  Alpaca **import** (read-only feed behind the verified hash chain) is untouched.
- **Trust boundary preserved:** the paper desk is clearly labeled simulation and is
  **never** conflated with the verified (real-broker-import) track record. Positions/
  cash/equity/PnL stay **derived** from the `paper_fills` ledger (codebase rule).
- **Mock-first:** `PAPER_PRICE_SOURCE=mock` is the zero-setup dev default
  (deterministic, no key); `massive` is opt-in via `MASSIVE_API_KEY`. The Massive
  client mirrors the Alpaca `Mock*`/`*HTTPClient` Protocol pattern.

## Data model (Prisma source of truth + SQLAlchemy mirror, same commit)

Follow the `change-db-schema` rule (edit `schema.prisma`, hand-mirror in
`engine/db/models.py` + `__init__.py`).

**Kept (reused):** `paper_accounts` (desk + mirror), `paper_fills` (executed ledger;
mirror fills carry `originFillId`). The mirror-scaling invariant is unchanged.

**Changed:** enum `PaperFillSource { mock, paper }` -> `{ mock, massive }`
(`paper` = "real Alpaca paper order" is retired; `massive` = "priced from a real
Massive quote"). Update the `paper_fills.price` doc comment (market fills now carry
slippage; mirrors inherit the same desk fill price, so they stay exactly
proportional). NOTE: this enum change requires `pnpm db:push`; existing demo
`paper_fills` rows are simulation and can be reseeded.

**Added enums:** `PaperOrderType { market, limit }`,
`PaperOrderStatus { pending, filled, canceled, rejected, expired }`.

**Added table `paper_orders` (`PaperOrder`)** — order intent/lifecycle (desk orders
only; investors don't place orders): `id`, `accountId` (FK paper_accounts, a desk),
`symbol`, `side TradeSide`, `type PaperOrderType`, `qty Decimal(20,8)`,
`limitPrice Decimal(20,8)?` (required iff limit), `status PaperOrderStatus
@default(pending)`, `priceSource PaperFillSource`, `filledPrice Decimal(20,8)?`,
`filledQty Decimal(20,8)?`, `filledAt Timestamptz?`, `canceledAt Timestamptz?`,
`rejectReason String?`, `createdAt`, `updatedAt`. Indexes: `@@index([accountId,
status])`, `@@index([status, type])` (sweep finds pending limits),
`@@index([accountId, createdAt])`. A market order is recorded `filled`; a limit
order is `pending` -> `filled`/`canceled`/`expired`.

## Engine — Massive market-data client (new `engine/massive/`, mirrors `engine/alpaca/`)

- `client.py`: `MassiveSnapshot(symbol, price, day_volume, prev_close?)`,
  `MarketStatus(is_open)`; Protocol `MassiveClient` (`get_snapshot`,
  `get_snapshots`, `market_status`); `MockMassiveClient` (deterministic price +
  large volume, `is_open=True` default; no key); `MassiveHTTPClient` (gated by
  `MASSIVE_API_KEY`, `httpx` GET to Massive snapshot/last-trade/market-status,
  host-pinned to `massive.com`, pure unit-tested parsers like Alpaca's `_parse_fill`;
  endpoint/field mapping finalized against the Massive docs via WebFetch at build).
  Errors `MassiveBackendUnavailable`/`MassiveConnectError` -> 503/502. Factory
  `get_massive_client(source_override=None)` keyed on `PAPER_PRICE_SOURCE`.
- `__init__.py`: exports.

## Engine — matching + routes + config

- New `engine/paper/matching.py` (pure, deterministic): `apply_slippage(price,
  side, seed)` in `[PAPER_SLIPPAGE_MIN_BPS, PAPER_SLIPPAGE_MAX_BPS]` (buys up/sells
  down; deterministic seed from `(symbol, side, qty, price, nonce)`);
  `check_liquidity(qty, day_volume)` -> `LiquidityError` if `qty >
  PAPER_MAX_VOLUME_SHARE * day_volume`; `limit_triggered(side, limit, quote)` (buy
  fills when quote<=limit, sell when quote>=limit; fills at the limit price);
  `MarketClosedError`, `InsufficientFundsError`. Reuse `engine/paper/sim.py`
  `compute_order` (FIFO + mirror scaling) for the actual fill+mirror math, passing
  the matched `fill_price`.
- Modify `engine/routes/paper.py`:
  - `POST /paper/order` (secret): add `type` + `limit_price`. Read desk + ledger +
    active mirrors (as today). **market**: enforce market-open -> Massive/mock
    snapshot -> liquidity check -> slippage price -> desk-cash (buy) / oversell
    (sell) check -> `compute_order(fill_price=...)` -> return fills + `price_source`.
    **limit**: validate + liquidity -> return `pending` (no fill). Remove the Alpaca
    `paper`-backend branch + `_place_paper_backend_order`.
  - `POST /paper/sweep` (secret): find `pending` `limit` orders, batch Massive
    snapshots, and per order return `fill` (price/qty + computed desk+mirror fills)
    / `skip` / `reject(reason)`.
  - `GET /paper/quotes?symbols=` (public, rate-limited): `{ market_open, quotes }`
    for live-marking desk + mirror positions.
- Modify `engine/config.py`: add `PAPER_PRICE_SOURCE` (default `mock`),
  `MASSIVE_API_KEY`, `MASSIVE_BASE_URL` (host-pinned), `MASSIVE_TIMEOUT_S`,
  `PAPER_SLIPPAGE_MIN_BPS` (1), `PAPER_SLIPPAGE_MAX_BPS` (5),
  `PAPER_MAX_VOLUME_SHARE` (0.01); remove `alpaca_order_fill_wait_s` /
  `alpaca_order_poll_interval_s`. Boot guards mirror the Alpaca ones.
- Modify `engine/alpaca/client.py` + `__init__.py`: **remove** `place_paper_order`,
  `AlpacaOrderFill`, `AlpacaOrderError`, `_parse_order`, `_ORDER_*`. Keep all of
  import (read-only), `MockAlpacaClient`, `get_alpaca_client`, `get_broker_client`.
- Register nothing new in `main.py` (paper router already included); confirm the
  new endpoints live under it.

## Web

- `lib/engine.ts` (modify): `placePaperOrder` gains `type`/`limitPrice`, source
  `'mock'|'massive'`; add `sweepPaperLimits()` and `getPaperQuotes()` wrappers +
  types + a budget. Same shared-secret/`fetchWithTimeout`/`EngineHttpError` pattern.
- `lib/paper.ts` (modify): `derivePaperAccount` (and the equity curve) accept an
  optional live `markPrices` map so unrealized PnL/equity reflect current Massive
  quotes (falls back to last-fill price). Pure, display-only.
- `lib/paper-mirror.ts` (modify): `Source` type `'mock'|'paper'` -> `'mock'|'massive'`.
- `lib/cron.ts` (new): `resolveCronSecret()` + constant-time `isCronAuthorized(req)`
  (mirrors `resolveEngineSecret`) for the server-to-server sweep route.
- API routes under `apps/web/src/app/api/paper/` (existing guard order CSRF ->
  session -> rate-limit -> Zod):
  - `order/route.ts` (modify): add `type`/`limitPrice`; require a **trader profile**
    (traders only); open `prisma.$transaction` with `SELECT ... FOR UPDATE` on the
    desk `paper_account` row; call engine for a priced decision; **re-check desk-cash
    (buy) / oversell (sell) under the lock**; persist the `paper_orders` row + (market)
    desk fill + mirror fills, or (limit) a `pending` order. Engine 4xx -> surfaced,
    nothing persisted.
  - `order/cancel/route.ts` (new): cancel a pending limit you own via status-guarded
    `updateMany where id & status='pending'` (race-safe vs a concurrent sweep fill).
  - `sweep/route.ts` (new): server-to-server (`isCronAuthorized`, no CSRF/session) ->
    engine sweep -> per-desk `$transaction` + `FOR UPDATE` + re-check + status-guarded
    `-> filled`; returns `{swept, filled, skipped, rejected}`.
  - `invest/route.ts` (keep): investor allocation/mirror open (the "track my capital"
    entry) stays; light review for the source-enum rename.
- UI (functional; you review visuals): `dashboard/paper/page.tsx` (trader desk:
  market/limit order ticket, **open-orders list + cancel**, live-marked positions/PnL);
  `dashboard/paper/[traderSlug]/page.tsx` (investor mirror: live-marked tracking of
  allocated capital); `dashboard/page.tsx` (investor "my allocations" summary = sum of
  mirror equities, live-marked; trader desk link). Components: extend
  `paper-order-form.tsx` (type/limit), new `paper-open-orders.tsx`, update
  `paper-account-view.tsx`/`paper-equity-chart.tsx` for live marks; keep
  `paper-invest-button.tsx`, `paper-sim-banner.tsx`, and the `/t/[slug]` "Mirror in
  paper" CTA.
- `scripts/paper-sweep.mjs` (new) + `package.json` `"paper:sweep"`: one-shot POST of
  `CRON_SECRET` to `/api/paper/sweep` (cron/interval now; Inngest later).

## Edge-case defenses (ticket §5 -> mechanism)

- **Race / double-spend**: per-desk `SELECT ... FOR UPDATE`; cash/oversell re-checked
  under the lock; status-guarded `updateMany` on cancel + sweep-fill; engine/network
  calls kept outside the lock; all multi-step writes in `prisma.$transaction`.
- **Validation**: insufficient desk cash (Decimal cash >= notional), negative/zero qty
  (Zod `.positive()` + engine), selling unowned (`OversellError`), `limitPrice`
  required+positive for limits.
- **Market state**: market order while closed -> 4xx "markets closed"; limits rest;
  Massive `market-status` drives it on the live source (mock defaults open).
- **API timeout / outage**: `httpx` + `fetchWithTimeout` budgets; Massive failure ->
  502/503 and **nothing is persisted** (no half-fill).
- **Rounding**: `Decimal` end-to-end; quanta qty/price 8dp, USD 2dp,
  `ROUND_HALF_EVEN`; notional in Decimal then quantized; mirrors stay `desk x ratio`.

## Env, docs, tests, lifecycle

- `.env.example` (modify): `PAPER_PRICE_SOURCE`, `MASSIVE_API_KEY`, `MASSIVE_BASE_URL`,
  slippage/volume knobs, `CRON_SECRET`; note Alpaca paper-order vars are removed.
- Docs: `docs/massive-setup.md` (new); update `docs/architecture.md` (engine surface +
  data model + Massive external), `docs/codebase-map.md`, `docs/alpaca-setup.md`
  (import-only now), `docs/transition-to-live.md` (paper-order seam removed),
  `CLAUDE.md` "what's built" then `pnpm agent-docs:sync` (regenerates `AGENTS.md`).
- Tests: engine `tests/test_massive_client.py` (new; mock determinism + pure parsers),
  update `tests/test_paper_sim.py` (slippage/limit-trigger/liquidity/source) and
  `tests/test_alpaca_client.py` (drop order-placement tests); web
  `tests/paper-live-mark.test.mjs` (live-mark overlay + funds predicate).
- Copy this plan to `plans/2026-06-17-massive-paper-trading.md` first; delete it
  (here + repo) when fully implemented and verified.

## Explicit file list

**Create:** `engine/massive/{__init__.py, client.py}`, `engine/paper/matching.py`,
`apps/engine/tests/test_massive_client.py`, `apps/web/src/lib/cron.ts`,
`apps/web/src/app/api/paper/order/cancel/route.ts`,
`apps/web/src/app/api/paper/sweep/route.ts`,
`apps/web/src/components/paper-open-orders.tsx`, `apps/web/tests/paper-live-mark.test.mjs`,
`scripts/paper-sweep.mjs`, `docs/massive-setup.md`,
`plans/2026-06-17-massive-paper-trading.md`.

**Modify:** `packages/db/prisma/schema.prisma`, `apps/engine/engine/db/{models.py,
__init__.py}`, `engine/config.py`, `engine/routes/paper.py`,
`engine/alpaca/{client.py, __init__.py}`, `apps/engine/tests/{test_paper_sim.py,
test_alpaca_client.py}`, `apps/web/src/lib/{engine.ts, paper.ts, paper-mirror.ts}`,
`apps/web/src/app/api/paper/order/route.ts`, `apps/web/src/app/api/paper/invest/route.ts`,
`apps/web/src/app/dashboard/{page.tsx, paper/page.tsx, paper/[traderSlug]/page.tsx}`,
`apps/web/src/components/{paper-order-form.tsx, paper-account-view.tsx, paper-equity-chart.tsx}`,
`.env.example`, `package.json`, `docs/{architecture.md, codebase-map.md, alpaca-setup.md,
transition-to-live.md}`, `CLAUDE.md` (+ `AGENTS.md` via sync).

**Remove (code paths, within modified files):** Alpaca `place_paper_order` +
`AlpacaOrderFill`/`AlpacaOrderError`/`_parse_order`/`_ORDER_*`; the `source="paper"`
order branch in `engine/routes/paper.py`; `alpaca_order_*` settings.

## Verification (for you — I will not run anything)

1. `pnpm db:generate && pnpm db:push` (applies the enum change + `paper_orders`;
   reseed demo paper data if needed).
2. `pnpm lint && pnpm typecheck && pnpm test`.
3. `pnpm dev`, sign in as a trader: place a market buy (fills with slippage), a limit
   buy below market (stays pending), then `pnpm paper:sweep` after the mock price
   crosses (or on the `massive` source) to fill it; cancel a pending limit; confirm
   desk positions/cash/PnL reconcile.
4. Sign in as an investor, "Mirror in paper" a trader, confirm the mirror tracks the
   trader live (positions marked at Massive quotes) and the allocations summary sums.
5. Optional: `PAPER_PRICE_SOURCE=massive` + `MASSIVE_API_KEY` (see
   `docs/massive-setup.md`) for real quotes + real market hours.
