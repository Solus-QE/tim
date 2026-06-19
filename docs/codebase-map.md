# tim — Codebase map

Last updated: 2026-06-01.

> **Purpose:** the file-level "where does X live" map. When you come back to
> this repo cold, read this instead of re-scanning the tree. `architecture.md`
> is the *shape and why*; this is the *where*. Keep it current when you add or
> move a feature.

## Top level

| Path | What |
|---|---|
| `apps/web/` | Next.js 15 app (App Router, TS). User-facing surfaces + all DB writes. |
| `apps/engine/` | Python 3.12 FastAPI engine. Hash chain, mirror, Alpaca, Stress Lab. |
| `packages/db/` | Prisma schema (source of truth) + Prisma client singleton. |
| `infra/` | `docker-compose.yml` — local Postgres 16. |
| `scripts/` | `setup.mjs` (the `pnpm setup` one-shot); `paper-sweep.mjs` (the `pnpm paper:sweep` limit-order worker). |
| `docs/` | This map, architecture, security, stress-lab, regulatory, competitive, yc-pitch, alpaca-setup. |
| `.claude/skills/` | Workflow skills (add-api-route, add-engine-route, change-db-schema, add-stress-regime, add-investor-persona, work-on-auth, seed-demo-data, verify-engine-page). |
| `.env` (untracked) | Shared by web + engine. `.env.example` documents every var. |

## packages/db

| Path | What |
|---|---|
| `prisma/schema.prisma` | **Source of truth** for the schema + migrations. 20 models (see architecture.md data model). |
| `src/client.ts` | Prisma client singleton via `globalThis` (avoids dev hot-reload connection storms). |
| `src/index.ts` | Re-exports the client + generated types as `@tim/db`. |

## apps/engine (Python)

| Path | What |
|---|---|
| `engine/main.py` | FastAPI app factory: body-size cap middleware, CORS allow-list, router includes. `run()` binds :8000. |
| `engine/config.py` | `get_settings()` (pydantic-settings); reads root `.env`; prod fail-fast on dev engine secret; Alpaca backend config. |
| `engine/verification/hash_chain.py` | **Load-bearing.** `canonical_repr`, `hash_trade`, `build_chain`, `verify_chain`, `merkle_root`. Version tag `tim/v1`. |
| `engine/verification/anchor.py` | OpenTimestamps wrapper (anchor a chain root to Bitcoin; flag-gated by `OTS_ANCHORING_ENABLED`). |
| `engine/mirror/replay.py` | `replay_for_investor(trades, allocation_usd, …)`. FIFO; investor PnL = trader PnL × ratio (exactly linear). |
| `engine/analytics/performance.py` | Equity curve + Sharpe/Sortino/max-DD/win-rate metrics over a chain. |
| `engine/stress/dna.py` | `derive_dna(trades, slug, chain_root)` → `StrategyDNA` (behavior fingerprint, JSONB-stored). |
| `engine/stress/paths.py` | The 6 regime factories + `_REGISTRY`; `list_paths()`, `get_path()`. Add regimes here. Also the custom-regime builder primitives (`canonical_custom_spec`, `build_custom_path`, `custom_regime_id`, `CustomRegimeSpec`). |
| `engine/stress/policy.py` | `BehaviorPolicy.from_dna()`, `decide_action()` (6-step decision tree), `derive_trailing_metrics()`. |
| `engine/stress/simulator.py` | `simulate(dna, path)` → `StressResult`. Calibration constants (alpha decay, slippage, SIM_START_EQUITY). Also `AdversaryProfile` + the `_fill_cost_bps` hook for adversarial resilience. |
| `engine/stress/adversary.py` | `assess_resilience(dna, path)` → `ResilienceResult`; baseline vs adversarial run + the resilience score. `DEFAULT_ADVERSARY` (8 bps/fill, 3× stops). |
| `engine/stress/personas.py` | Investor Persona Lens — 4 deterministic archetypes reading a `StressResult`. |
| `engine/alpaca/client.py` | `MockAlpacaClient` (default, no creds) + `AlpacaHTTPClient` (httpx, paper/live Trading API). **Import only** (read-only GET) — no order placement; paper desk orders are Alpaca-data-priced in-engine. |
| `engine/marketdata/client.py` | `MockMarketDataClient` (default, no creds, deterministic quotes) + `AlpacaDataClient` (Alpaca Market Data REST via httpx, read-only; batch snapshots + historical bars + cached clock; `UnknownSymbolError` on a bad ticker). Prices the paper desk. |
| `engine/paper/sim.py` | Paper-trading compute (PAPER ONLY): `compute_order()` fills a desk order at a given fill price and scales it into each mirror by `allocation/desk` ratio; FIFO realized PnL; `OversellError`. Pure, no DB. |
| `engine/paper/matching.py` | Paper matching mechanics (PAPER ONLY): `apply_slippage`, `check_liquidity`, `limit_triggered`, `derive_cash`. Pure. |
| `engine/paper/equity.py` | Dynamic, evenly-spaced equity curve from historical bars: `build_equity_curve` (cash + held*close per bar) + adaptive `pick_timeframe`. Pure. |
| `engine/db/models.py` | **SQLAlchemy mirror** of `schema.prisma`. Hand-kept in sync. |
| `engine/db/session.py` | `get_session()` context manager (the single committer). |
| `engine/tools/seed_mock_trader.py` | `pnpm seed:trader` — seeds demo traders + chain + anchor. |

### Engine routes (`engine/routes/`) → HTTP surface

| File | Endpoint(s) | Auth |
|---|---|---|
| `health.py` | `GET /health` | public |
| `verification.py` | `GET /verify/{slug}` | public, read-only |
| `chain.py` | `POST /chain/build` | shared secret |
| `mirror.py` | `GET /mirror/{slug}` | public, read-only |
| `alpaca.py` | `POST /alpaca/import` | shared secret |
| `stress.py` | `GET /stress/regimes`, `POST /stress/{run,compare,custom,resilience,interview}` | public, rate-limited |
| `paper.py` | `POST /paper/{order,sweep,quotes,equity-curve}` (PAPER ONLY; Alpaca-data-priced market/limit + limit sweep + live marks + bars-based equity curve) | shared secret |
| `_auth.py` | `require_engine_secret()` — constant-time `Bearer` check | (helper) |
| `_rate_limit.py` | `rate_limit(request, bucket=, limit=, window_s=)` | (helper) |

`stress.py` also holds the shared cache/persist helpers `_resolve_dna_row` and
`_get_or_run_report` (used by both `/run` and `/compare`) and
`_ensure_regimes_seeded`.

### Engine tests (`apps/engine/tests/`, run by `pnpm test`)

`test_hash_chain.py` (the chain invariants — must always pass),
`test_anchor.py`, `test_performance.py`, `test_mirror.py`,
`test_alpaca_client.py`, `test_chain_route.py`, `test_personas.py`,
`test_stress_compare.py`, `test_stress_custom.py`, `test_adversary.py`, `test_config_guards.py`
(prod secret fail-fast), `test_route_security.py`, `test_paper_sim.py` (paper
fill + mirror-scaling + FIFO + oversell), `test_marketdata_client.py` (mock quotes
+ pure parsers + bars + unknown-symbol), `test_paper_matching.py` (slippage +
liquidity + limit-trigger + cash), `test_paper_equity.py` (curve marking +
adaptive timeframe). The engine CI job runs
**without Postgres**, so the
DB-touching route paths are only exercised by running the app live.

## apps/web (Next.js)

### Pages (`src/app/`)

| Route | File | What |
|---|---|---|
| `/` | `(marketing)/page.tsx` | Landing + waitlist capture. |
| `/how-it-works` | `(marketing)/how-it-works/page.tsx` | SMA / sub-advisor / fee explainer. |
| `/marketplace` | `marketplace/page.tsx` | Trader directory. |
| `/leaderboard` | `leaderboard/page.tsx` | Ranked traders. |
| `/t/[slug]` | `t/[slug]/page.tsx` | **Public trader profile** (verification + metrics + equity curve). |
| `/t/[slug]/stress` | `t/[slug]/stress/page.tsx` | Single-regime Stress Lab + persona lens + investor-$ overlay. |
| `/t/[slug]/stress/compare` | `t/[slug]/stress/compare/page.tsx` | Multi-regime overlay + ranked matrix. |
| `/verify/[slug]` | `verify/[slug]/page.tsx` | Independent chain re-verification view. |
| `/dashboard` | `dashboard/page.tsx` | Signed-in home. |
| `/dashboard/mirror[/...]` | `dashboard/mirror/…` | Mirror simulation dashboards (historical replay). |
| `/dashboard/paper[/...]` | `dashboard/paper/…` | **Paper-trading** hub (trader desk: place orders + positions/fills) and per-trader investor mirror account (`[traderSlug]`). PAPER ONLY. |
| `/dashboard/{trader,investor}/onboarding` | `dashboard/*/onboarding/page.tsx` | Onboarding flows. |
| `/contact` | `(marketing)/contact/page.tsx` | Contact form (waitlist + topic-routed message; legal pages link here with `?topic=` preselected). |
| `/admin/…` | `admin/{traders,investors,subscriptions,messages}/…` | Admin queue + management (guarded by `requireAdmin`). |
| `/sign-in`, `/sign-in/verify` | `sign-in/…` | Email/password, registration, magic-link verification/recovery. |
| `/dashboard/security` | `dashboard/security/page.tsx` | Password, 2FA setup, active sessions. |
| `/loi/[id]` | `loi/[id]/page.tsx` | Letter-of-intent view/sign. |
| `/about`, `/press`, `/legal/regulatory`, `/legal/security` | static pages | — |
| infra | `layout.tsx`, `error.tsx` (hides stack traces), `not-found.tsx`, `sitemap.ts`, `robots.ts`, `opengraph-image.tsx` | — |

### API routes (`src/app/api/`) — see the **add-api-route** skill

| Path | Purpose |
|---|---|
| `auth/sign-in`, `auth/register`, `auth/sign-out`, `auth/magic-link`, `auth/magic-link/redeem` | Auth flows; password sign-in, registration, session revocation, magic-link redeem persists `magic_link_consumed`. |
| `account/password`, `account/2fa/{setup,verify,disable}` | Account security flows; password changes revoke other sessions, TOTP secrets are encrypted. |
| `trader/onboard`, `trader/alpaca-preview` | Trader onboarding (Alpaca-only; server re-fetch). |
| `investor` | Investor profile upsert. |
| `intent`, `intent/activate`, `intent/withdraw`, `intent/loi` | Allocation intents + LOI lifecycle. |
| `paper/order`, `paper/order/cancel`, `paper/sweep`, `paper/invest` | Paper-trading: place a desk market/limit order (desk lock + funds/oversell re-check; engine prices via Alpaca data + mirrors; web persists); cancel a pending limit; the cron sweep (`CRON_SECRET`) that fills resting limits; open an investor paper mirror account. PAPER ONLY. |
| `watchlist` | Investor watchlist toggle. |
| `subscribe` | Waitlist email capture + optional topic-routed contact message (appends to `contact_messages`). |
| `verify/[slug]` | Web proxy to engine verify. |
| `admin/trader/[id]/[decision]`, `admin/investor/[id]/[decision]` | Approve/reject (writes `admin_audit`). |
| `admin/users/[id]`, `admin/subscriptions/export`, `admin/messages/export` | Admin user delete; CSV exports (formula-defanged via `lib/csv.ts`). |
| `healthz` | Web liveness. |

### lib (`src/lib/`)

| File | What |
|---|---|
| `auth.ts` | Signed session-cookie envelope + DB session lookup/revocation: `getSession`, `requireSession`, `requireAdmin`, `setSessionCookie`, `upsertUser`. |
| `password.ts` | scrypt password hashing, verification, and password policy. |
| `totp.ts` | TOTP secret generation/encryption, otpauth URL building, code verification. |
| `magic-link.ts` | `issueMagicLinkToken`, `verifyMagicLinkToken`, `consumeMagicLinkToken` (Postgres-backed single-use), `deliverMagicLink` (Resend→webhook→console). |
| `auth-secret.ts` | Central `AUTH_SECRET` resolver (≥32 chars in prod). |
| `csrf.ts` | `isSameOrigin`, `originRejectedResponse`. |
| `rate-limit.ts` | `rateLimit`, `clientIdFromRequest`, `rateLimitResponse`. |
| `route-guards.ts` | Pure predicates: `isLikelyCuid`, `safeFilenameFromSlug`, `directSignInAllowed`, admin guards. |
| `engine.ts` | **The only engine client.** Typed wrappers + per-call timeouts + shared-secret header (incl. the paper order / sweep / quotes wrappers). |
| `cron.ts` | `isCronAuthorized()` — constant-time `CRON_SECRET` Bearer check for the server-to-server paper sweep route. |
| `db.ts` | Re-exports the Prisma singleton from `@tim/db`. |
| `traders.ts`, `derived-metrics.ts` | Trader queries + client-side metric helpers. |
| `paper.ts` | `derivePaperAccount()` (display-only positions/cash/equity/PnL from a paper fill ledger, FIFO, marked at last fill price) + `derivePaperEquityCurve()` (per-fill equity time series for the chart). Never persisted. |
| `paper-mirror.ts` | Money-safe (`Prisma.Decimal`) scaling of a desk's fill history into a new investor mirror. `mirrorRatio()` + `seedMirrorFills()`; used by `/api/paper/invest` to seed a mid-stream mirror with `desk x ratio` so it stays exactly proportional from inception. Quantization matches engine `sim.py`. |
| `utils.ts` | `cn()` etc. |

### Components (`src/components/`)

Domain: `trader-card`, `verification-badge`, `performance-chart`,
`instrument-breakdown`, `mirror-equity-chart`, `stress-chart`,
`stress-compare-chart`, `investor-overlay`, `custom-regime-builder`, `express-interest`,
`paper-invest-button`, `paper-order-form`, `paper-open-orders`, `paper-account-view`,
`paper-equity-chart`, `paper-sim-banner`,
`watch-button`, forms (`sign-in-form`, `investor-onboarding-form`,
`trader-onboarding-form`, `loi-sign-form`, `waitlist-form`,
`account-security-panel`), chrome
(`site-header`, `site-footer`, `admin-nav`, `admin-*-row`,
`admin-delete-user-button`). Primitives: `ui/{button,input,card}`.

### Web tests (`apps/web/tests/`, run by `pnpm test`)

`route-guards.test.mjs`, `admin-guards.test.mjs`, `auth-session.test.mjs`,
`magic-link.test.mjs`, `password.test.mjs`, `totp.test.mjs`
(`node:test` + `tsx`). They test the pure guards from `lib/route-guards.ts`
plus session, magic-link, password-hash, and TOTP invariants, because the
routes themselves need a live DB.

## Running locally

`pnpm dev` runs web (:3000) + engine (:8000). `.env.example` points
`ENGINE_URL` at `http://localhost:8000`; if you change `ENGINE_PORT`, change
`ENGINE_URL` with it. Run `pnpm lint`, `pnpm typecheck`, and `pnpm test`
before pushing.
