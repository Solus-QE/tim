# tim — US Algorithmic Trader Capital Marketplace

> Working codename: `tim`. The platform connects profitable algorithmic traders with accredited investors, mirroring trades across Separately Managed Accounts (SMAs) under an RIA umbrella. This plan covers the pre-license MVP optimized for YC application, real signups, and a credible path to revenue.

---

## Context

**Why this exists.** The talent-and-capital gap is real: profitable algo traders can't legally manage outside capital without a hedge fund or RIA license, and accredited investors have no transparent, audited, low-minimum way to back individual quants. Darwinex proved the model in Europe with $432M allocated. No equivalent exists in the US.

**What we're optimizing for, in order:**
1. YC application strength (working product, real users, evidence of demand)
2. Trader and investor signups (waitlist + onboarding + LOIs)
3. A credible commercialization path (RIA partnership or licensing)

**What this plan IS:** a 3-month pre-license MVP plan plus a deep architectural foundation that won't be thrown away post-license.

**What this plan IS NOT:** a launch plan for live trade execution. We cannot legally move money until the RIA/Series 65 issue is solved. Everything we build pre-license is verification, discovery, demand capture, and a *simulated* mirroring engine running on paper accounts.

---

## Competitive landscape (verified May 2026)

| Platform | Profit-share model? | US-regulated? | Marketplace of individual traders? | Crypto track-record verification? | Gap we exploit |
|---|---|---|---|---|---|
| **Darwinex** | Yes (20% to trader) | **No** (UK/EU only) | Yes | No | Not in US |
| **Collective2** | No (flat monthly fee) | Yes (US only) | Signal newsletter, not capital | No | Different product entirely |
| **Tradetron** | Yes, partial | India primary; some US brokers | Yes | No | Not SEC-registered for SMA capital allocation |
| **Interactive Advisors** (closest US competitor) | Mostly mgmt fee | Yes (SEC RIA since 2008) | ~68 curated portfolios | No | Requires every PM to be an RIA → individual algo traders cannot list |
| **Numerai** | N/A (pool fund) | Yes | No (data scientists submit models) | N/A | Different model |
| **eToro / social copy** | No / not US-regulated for this | No (CFD-focused) | Yes | No | Cannot legally do profit share in US |

**Conclusion:** The exact concept (open marketplace + sub-advisor umbrella + performance-fee + cryptographic verification + SMA structure + accredited-investor focus) does not exist in the US. Interactive Advisors is closest but is gated to RIAs and is fee-mostly, not performance-fee — meaning the individual quant cannot list there. This validates the gap.

**Implication for positioning:** Our pitch on competitive moat must explicitly include Interactive Advisors' existence ("they solved the technology, not the access"). YC will ask about this; we lead with the answer.

---

## Architecture decisions

### Stack

| Layer | Choice | Why |
|---|---|---|
| Web app (frontend + most backend) | **Next.js 15 App Router (TypeScript)** | Fastest stack for a B2B marketplace product. Single repo, single deploy. Server actions + React Server Components for most logic. |
| Trade engine + verification | **Python 3.12 service (FastAPI)** | The crypto/quant libraries (`hashlib`, numpy, the OpenTimestamps client) are Python-native, so the hash chain and analytics live where the mature tooling is. Single-purpose microservice — small surface area. (The Alpaca broker integration is plain REST and doesn't drive this choice.) |
| DB (primary) | **PostgreSQL 16** via Prisma (Next) + SQLAlchemy 2 (Python) | Transactional core. One schema, both services connect. |
| Cache / real-time | **Redis** (Upstash) | Pub/sub for trade events, rate-limited queues for Alpaca polls. |
| Auth | **Custom email/password + TOTP + signed sessions + magic links** | No external provider. scrypt password hashes, authenticator-app 2FA, HMAC-signed `__Host-` session cookies backed by revocable `user_sessions`, and single-use magic-link tokens for verification/recovery (`lib/auth.ts`, `lib/password.ts`, `lib/totp.ts`, `lib/magic-link.ts`, `lib/auth-secret.ts`). See architecture.md. |
| Accredited investor KYC | **Parallel Markets** (sandbox first) | Purpose-built for accredited verification with SEC-defensible records. |
| E-signatures | **DocuSign** API | LOIs, Investment Management Agreements (when live). Sandbox until needed. |
| Object storage | **Cloudflare R2** | For uploaded statements, ID docs, signed agreements. S3-API compatible, zero egress fees. |
| Hosting (web) | **Vercel** | Next.js native, edge functions, preview deploys per PR. |
| Hosting (Python service) | **Fly.io** | Cheap, simple Dockerfile deploys, good for long-running connections. Will move to AWS later if needed. |
| Background jobs | **Inngest** | TypeScript-native job queue with durable execution; far less ops than running Temporal/SQS ourselves. |
| Observability | **Sentry** + **Axiom** | Errors + structured logs. Standard. |
| Crypto verification | **OpenTimestamps** (Bitcoin anchoring) + internal SHA-256 hash chain | Free, public, mathematically provable. Better than rolling our own. |

### Why a two-service architecture (not pure monorepo)

The Next.js app handles 90% of the surface area: marketing site, auth, dashboards, marketplace, profile pages, billing UI, content. The Python service has one job: hash trades, run analytics, and pull executions from Alpaca. Splitting them:
- Lets the trade engine run on a process that doesn't restart on every UI deploy.
- Allows the verification crypto and analytics to use the best Python libs without contorting around Node. (Alpaca is plain REST over HTTPS — equally callable from Node — so the broker integration is not itself a reason for the split.)
- Adds one HTTP boundary, not more. Both services share a single Postgres database.

### Monorepo layout

```
tim/
├── apps/
│   ├── web/                  # Next.js 15 — marketing, dashboards, marketplace
│   └── engine/               # Python FastAPI — Alpaca, verification, analytics
├── packages/
│   ├── db/                   # Prisma schema (source of truth for both services)
│   ├── shared-types/         # TS types generated from Prisma + Python pydantic
│   └── ui/                   # shadcn/ui components, design system
├── infra/                    # Dockerfile, fly.toml, vercel.json, env templates
├── docs/                     # Investor memo, regulatory notes, RIA partner outreach
├── .github/workflows/        # CI: typecheck, test, lint, build
├── package.json              # pnpm workspaces
├── pnpm-workspace.yaml
└── README.md
```

---

## Phased roadmap

### Phase 0 — Foundation (this session)
Goal: A working repo, deployable shell, schema, and the verification engine's first cryptographic primitive. No mocks-of-mocks; what we ship should be production-quality even if the surface is small.

**Deliverables:**
1. Monorepo skeleton with pnpm workspaces
2. Next.js 15 app boots with Tailwind, shadcn/ui, and custom signed-cookie + magic-link auth (no Clerk — see architecture.md)
3. Python FastAPI service boots with health endpoint
4. Prisma schema covering: users, trader profiles, investor profiles, trades, verification anchors, allocations (intents), accredited verifications, LOIs
5. Shared types between TS and Python
6. The cryptographic hash chain library (Python): given a list of trades, produce a deterministic hash, anchor to OpenTimestamps, verify integrity
7. Landing page that explains the platform clearly, with email capture for both traders and investors
8. Trader public profile page rendering verified performance from mock data
9. Local dev workflow that runs both services with a single command
10. README with architecture, dev setup, regulatory disclaimer, and roadmap

### Phase 1 — Verification engine + Alpaca paper (week 2–3) — **shipped**
- [x] Verify, hash, and anchor every trade (`apps/engine/engine/verification/`)
- [x] Performance metrics: Sharpe, Sortino, max drawdown, monthly returns, win rate, time-weighted returns (`apps/engine/engine/analytics/`)
- [x] Trader dashboard: connect Alpaca, see your verified history, generate your public profile (`/dashboard/trader/onboarding`, Alpaca-only — the earlier CSV-paste path was removed because user-pasted trade lists defeat the verification thesis)
- [x] "Verify this profile" public endpoint: anyone can re-hash the displayed trades and confirm the chain matches (`/verify/[slug]`)
- [x] Alpaca integration architecture: `MockAlpacaClient` (default, no creds) + `AlpacaHTTPClient` (httpx → Alpaca Trading API over HTTPS, read-only). Engine route `POST /alpaca/import`, web BFF `/api/trader/alpaca-preview`. **Mock backend works today;** the paper backend activates after the external steps in `docs/alpaca-setup.md` (create an Alpaca account, generate paper API keys, flip `ALPACA_BACKEND=paper`). No software to install — Alpaca is a hosted REST API.

### Phase 2 — Marketplace + investor side (week 4–6)
- Investor signup + accredited verification via Parallel Markets sandbox
- Marketplace UI: browse trader profiles, filter by Sharpe/drawdown/strategy
- Trader detail page with full charts
- "Express interest" + non-binding LOI flow (DocuSign)
- Investor dashboard: watchlist, LOIs in flight

### Phase 3 — Simulated mirroring engine (week 7–9)
- Paper-only trade mirroring: when a trader paper-trades, mirror into simulated investor accounts
- Proportional sizing, partial-fill handling, fractional shares
- Per-investor reporting: positions, P&L, performance attribution
- High-watermark performance fee calculation (simulated, displayed only)

### Phase 4 — YC application package (week 10–12)
- Polish the landing page with social proof
- Outreach to algo trading communities, target: 30 verified traders + 50 verified investors with LOIs
- Founder demo video
- YC application draft + supporting docs
- RIA partnership outreach: identify 5–10 RIAs, send intro deck

### Post-license phases (out of scope for this plan, documented for completeness)
- Phase 5: RIA registration / partnership lands → enable live trade mirroring
- Phase 6: Alpaca Broker API managed SMAs — open and manage investor
  sub-accounts under the RIA and mirror trades into them; production
  performance-fee collection on a high-watermark basis
- Phase 7: Multi-broker (Schwab API, others)
- Phase 8: Institutional capital (family offices)

---

## What gets built in this session (Phase 0 in detail)

The goal is to set a foundation that survives all subsequent phases. Concretely, by end of session:

### Repo + tooling
- `pnpm` workspaces with `apps/web`, `apps/engine`, `packages/db`, `packages/shared-types`, `packages/ui`
- TypeScript strict mode, ESLint, Prettier, `tsc --noEmit` clean
- Python: `uv` for env+deps, `ruff` for lint, `pyright` for typecheck, `pytest` for tests
- Single `pnpm dev` command that spins up Next + Python + (optional) local Postgres via Docker
- `.env.example` documenting every env var

### Database schema (Prisma)
Tables:
- `User` — email + role (trader | investor | admin). (A vestigial `clerkId` column survives from the original Clerk plan, now filled with a synthetic `email:<addr>` value.)
- `TraderProfile` — display name, bio, strategy description, Alpaca account ref, status (draft|pending|verified|paused), public_slug
- `InvestorProfile` — display name, accredited_status (unverified|pending|verified|expired), parallel_markets_id
- `Trade` — trader_id, instrument, side, qty, price, executed_at, alpaca_exec_id, hash, prev_hash, chain_index
- `VerificationAnchor` — root_hash, anchored_at, opentimestamps_proof (bytes), trade_range_start, trade_range_end
- `PerformanceSnapshot` — trader_id, as_of, equity, sharpe, sortino, max_dd, total_return, monthly_return
- `AllocationIntent` — investor_id, trader_id, amount_usd, status (interest|loi_signed|withdrawn), notes
- `LetterOfIntent` — allocation_intent_id, docusign_envelope_id, signed_at, pdf_url
- `EmailSubscription` — email, persona (trader|investor|both), source, created_at

### Cryptographic verification module (Python)
- `engine/verification/hash_chain.py`:
  - `Trade` dataclass mirroring DB row
  - `canonical_repr(trade)` — deterministic byte representation
  - `hash_trade(trade, prev_hash)` — SHA-256(canonical || prev_hash)
  - `build_chain(trades)` — list[Trade] → list of hashes
  - `merkle_root(hashes)` — for batched anchoring
- `engine/verification/anchor.py`:
  - `anchor_to_opentimestamps(root_hash)` — wraps `opentimestamps-client`
  - `verify_anchor(proof, root_hash)` — local verify
- `engine/tests/test_hash_chain.py` — exhaustive tests: same inputs → same hash, single-byte change breaks chain, tampering detected, anchor verification round-trips

### Next.js app
- App Router scaffold with `app/(marketing)/page.tsx` landing page
- Tailwind + shadcn/ui set up; design tokens for a serious-finance aesthetic (deep blue, white space, monospace numerics)
- `app/(marketing)/page.tsx` — clear value prop, two CTAs (I'm a trader / I'm an investor), email capture, trust signals
- `app/(marketing)/how-it-works/page.tsx` — explains SMA, sub-advisor model, performance fee, accredited investor requirement
- `app/t/[slug]/page.tsx` — public trader profile rendering verified performance (with mock data marker so we never accidentally show fake data as real post-launch)
- `app/api/subscribe/route.ts` — POST email + persona → DB
- Auth via signed-cookie sessions resolved per request (`getSession` / `requireSession` / `requireAdmin`); no middleware-based provider. Public pages need no session.

### Python engine
- FastAPI app with `/health`, `/verify/{trader_id}`, `/anchor` endpoints
- Pydantic models matching Prisma schema
- DB connection via SQLAlchemy 2.0 to the same Postgres
- One-shot CLI: `python -m engine.tools.seed_mock_trader` — populates a trader with realistic mock trades + computes the chain + writes anchor

### Docs (under `docs/`)
- `architecture.md` — the architecture decisions above, condensed
- `regulatory.md` — SEC/RIA/Series 65 status, what's allowed pre-license, what's not, plain-English disclaimer used on the live site
- `competitive.md` — the competitor table above, with sources
- `yc-pitch.md` — draft of the one-paragraph pitch + the 30-second pitch + the 5-minute pitch

### What we explicitly DO NOT build this session
- Real Alpaca API integration (paper keys are a next-phase wiring step)
- Real Parallel Markets integration (needs business signup; next phase)
- Real DocuSign integration (needs business signup; next phase)
- Any live trade execution path (illegal pre-license)
- A "fake demo" engine that pretends to be real to investors (would damage trust and is dishonest)

---

## Critical files to be created (this session)

These are the files whose content matters most; everything else is conventional scaffolding.

- `packages/db/prisma/schema.prisma` — the schema above
- `apps/engine/engine/verification/hash_chain.py` — core crypto primitive
- `apps/engine/engine/verification/anchor.py` — OpenTimestamps wrapper
- `apps/engine/engine/main.py` — FastAPI app
- `apps/engine/engine/db/models.py` — SQLAlchemy mirror of Prisma schema
- `apps/engine/engine/tools/seed_mock_trader.py` — generates a realistic mock trader with a verified chain (so the public profile page has something honest to render)
- `apps/web/src/app/(marketing)/page.tsx` — landing page
- `apps/web/src/app/(marketing)/how-it-works/page.tsx`
- `apps/web/src/app/t/[slug]/page.tsx` — trader profile
- `apps/web/src/app/api/subscribe/route.ts`
- `apps/web/src/components/performance-chart.tsx` — equity curve
- `apps/web/src/components/verification-badge.tsx` — "cryptographically verified" badge with proof link
- `apps/web/src/lib/db.ts` — Prisma client singleton
- `docs/regulatory.md` — load-bearing for trust
- `docs/competitive.md` — load-bearing for YC pitch
- `README.md` — replaces the current 1-line placeholder

---

## Verification (how we know this session is done)

1. `pnpm install && pnpm dev` brings up: Next.js on :3000, Python on :8000, Postgres on :5432
2. Visiting `localhost:3000` shows the landing page with the two CTAs and email capture
3. Visiting `localhost:3000/how-it-works` shows the explainer
4. Running `python -m apps.engine.engine.tools.seed_mock_trader` creates a mock trader and prints the chain root hash
5. Visiting `localhost:3000/t/[mock-slug]` shows the public profile page with verified performance, the chain root hash, and a "verify" link
6. `pnpm typecheck` is clean across the workspace
7. `cd apps/engine && pytest` runs and all hash-chain tests pass
8. `cd apps/engine && ruff check . && pyright` is clean
9. The README documents the dev setup in under 5 commands and discloses the regulatory status
10. `docs/regulatory.md` and `docs/competitive.md` exist and are honest, not marketing fluff

---

## Risks and mitigations (specific to Phase 0)

| Risk | Mitigation |
|---|---|
| OpenTimestamps client requires network access during dev | Make anchoring an explicit step; verification works offline. Tests use a fixture proof. |
| Next.js + Python sharing one DB causes migration coordination headaches | Prisma owns the schema; the Python service is read-mostly. Migrations always run from Next; Python regenerates SQLAlchemy models from the live schema. |
| Magic-link replay across restarts / scaled web instances | Persist consumed markers in `magic_link_consumed` keyed by `SHA-256(signature)`; shipped 2026-06-01. |
| Windows path issues in monorepo tooling | `pnpm` and `uv` handle this well. We test on the user's actual Windows env. |
| User accidentally believes seeded mock data is real | Mock profile is clearly marked `DEMO — NOT A REAL TRADER` in UI and in URL slug. |

---

## Open questions (defer until after Phase 0)

- Which RIA umbrella partner to approach first? (Phase 4 question)
- Series 65 study path: solo or hired CCO? (Phase 4 question)
- State-by-state registration strategy if we go solo on RIA. (Phase 5)
- Do we keep "tim" as the brand or rename? (Phase 4, before YC application)

---

## What success looks like at end of this session

A teammate can clone the repo, run `pnpm install && pnpm dev`, open localhost:3000, see a credible landing page, click into a mock trader profile, see verified performance with a cryptographic root hash, click "verify," and get a page explaining how the hash chain works and confirming the chain is intact. The Python engine is running, the database is populated, and the architecture is clearly extensible to real Alpaca integration in Phase 1. Every choice in the codebase will still be the right choice in 6 months.

---

# Phase 5 — Stress Lab (agent-swarm strategy stress testing)

> Status: **5a shipped; 5b remains specification.** Inspired by MiroFish (github.com/666ghj/MiroFish) but solving a different problem.
>
> **Shipped reality (read this first):** the spec below is the *original* multi-path design — a Monte-Carlo "distributional fan chart" with P10/P90 bands. What actually shipped (Stress Lab v2) is a **single deterministic path** per regime: the trader's behavior policy simulated day-by-day through the regime, one equity curve, no Monte Carlo, no distribution. The v1 multi-path approach was deliberately removed (it compounded per-trade edge into absurd positive returns under every regime). The canonical description of the shipped system is **[`docs/stress-lab.md`](stress-lab.md)** — defer to it wherever the "distribution / fan chart / P10 / P90" language below conflicts. Those references describe the superseded design, kept for historical context.

## Why this is in the plan

Today's verified track record answers *what did happen*. Investors' actual question is *what would happen under conditions the trader hasn't traded through.* Stress Lab fills that gap.

A platform that verifies *and* stress-tests is materially harder to replicate than one that just verifies, and the SEC's posture is overwhelmingly positive toward more risk disclosure — so this expands the moat in the same direction that protects us legally.

This is **not** an investor↔trader matchmaker. AI-powered allocation steering creates regulatory risk (Reg BI suitability) for low product value (the marketplace already does ranking). Stress Lab is a *disclosure tool* — the simulation outputs are shown to the investor; the investor still decides.

## Non-goals

- Replacing the marketplace's ranking / filtering with an AI matcher.
- Using LLM agents to *decide* allocations for investors.
- Real-time agent-driven market making or trade execution.
- Generating synthetic *trades* that get added to a trader's chain (would break verification's whole point).

The chain is sacrosanct. Stress Lab reads it; it never writes.

## The user surface

A new tab on every trader profile (`/t/[slug]/stress`) and a dashboard view for subscribed investors:

- **Pick a scenario** from a curated library or "custom" (parameterized synthetic regime).
- **See projected outcomes**: a distribution chart over many simulation paths — median equity curve, P10/P90 bands, worst-case drawdown, recovery time to prior high.
- **Compare scenarios side-by-side**: "this trader vs 2008 / vs 2020 / vs 1987."
- **Investor-allocation overlay**: same chart scaled to *their* mirrored account (re-uses Phase 3's mirror engine math).
- **Plain-English summary** generated from the numerics, with a strong "this is a simulation, not a prediction" disclaimer.

The pitch one-liner: *"This trader's verified Sharpe is 2.1. In a simulated 2008-style 8-month bear market, the model projects a 31% drawdown and 11-month recovery. Decide accordingly."*

## Architecture

Five components. Each is independently testable; the orchestration is what makes them a "swarm."

### 1. Strategy DNA extraction

Distill a trader's verified ledger into a behavior fingerprint. Stored as a `StrategyDNA` JSON blob per trader, regenerated whenever the chain extends:

- **Instrument universe + concentration**: top-N tickers, sector exposure, ETF vs single-name.
- **Hold-period distribution**: histogram of round-trip durations.
- **Entry/exit timing**: time-of-day clustering, day-of-week bias.
- **Win/loss skew**: avg win %, avg loss %, win-rate, fat-tail kurtosis.
- **Position-sizing model**: equal-risk vs notional-fixed vs leverage-scaled.
- **Regime sensitivity** (learned from observed trades): how does the trader's hit-rate change with realized vol, with market direction, with VIX level?
- **Reaction speed**: time from regime change to position adjustment.

Crucially the DNA is *descriptive*, not the trader's actual rules. Many trader algorithms are proprietary; the DNA captures observable behavior, which is all the simulation needs.

Implementation: `apps/engine/engine/stress/dna.py`. Pure function: `trades + market_context -> StrategyDNA`. Deterministic.

### 2. Market regime agents

A library of synthetic price-path generators. Each is an agent in the loose sense (parameterized stochastic process + optional LLM-driven event injection).

Curated regimes (initial library):

| Regime | Mechanic |
|---|---|
| **2008 GFC** | Replay actual SPY / sector path, optionally with synthetic noise. |
| **2020 COVID flash crash** | Same — historical replay with optional perturbation. |
| **1987 Black Monday** | Single-day -22% gap, slow recovery. |
| **Secular bull (1995–99)** | Trending up regime with low realized vol. |
| **Sideways grind (2015)** | Flat returns, choppy vol. |
| **Vol-of-vol spike** | Sudden 5x jump in realized vol, persistent. |
| **Stagflation '70s** | Slow inflation drag + nominal-flat equity. |
| **Custom** | User-specified parameters (target return, target vol, drawdown shape). |

Each regime is a function `(seed: int, days: int, instruments: list[str]) -> PricePaths`. The library is extensible — we can add new regimes without touching the simulator.

Implementation: `apps/engine/engine/stress/regimes/`. One file per regime. Each pure.

### 3. Simulator

Takes a `StrategyDNA` + `PricePaths` and projects what the trader would do under those paths. Outputs an `equity_curve` + `trade_log` per simulation path.

Two simulation styles:

- **Behavioral**: the DNA dictates rules-of-thumb (e.g. "exits when trailing stop hit, sizes by equal-risk"). Cheap, deterministic, no LLM. Default.
- **Agentic** (optional, opt-in): the DNA becomes an LLM-driven agent that re-evaluates positions each "day" given new market context. Slow, expensive, captures non-linear decision-making the rules-based DNA misses. For premium / on-demand only.

Behavioral path runs ~1000 sims of a year-long regime in a few seconds. Agentic path runs ~50 sims in a few minutes.

Implementation: `apps/engine/engine/stress/simulator.py`. Two backends sharing a result schema.

### 4. Adversarial agents (optional, Phase 5b)

Agents that *try to fade* the strategy — front-running, momentum reversal, liquidity withdrawal at exit time. Surface "how exploitable is this strategy if a smart competitor knew the playbook?" Only relevant for traders managing meaningful AUM.

### 5. Report agent

Consumes the multi-path simulation output and produces:

- Distributional metrics: median, P10, P90 equity curve.
- Worst path: max drawdown, recovery time, breach of investor's loss tolerance.
- Comparison to trader's actual recorded path.
- Plain-English summary (LLM, but cached per (trader_chain_root, regime, seed) tuple to keep cost flat).

Output goes to a `StressReport` table keyed by `(trader_id, regime_id, generated_at)` so we never re-run a sim for the same input.

## Data model additions

Three new tables, all read-mostly:

```prisma
model StrategyDNA {
  id              String   @id @default(cuid())
  traderId        String   @unique
  trader          TraderProfile @relation(fields: [traderId], references: [id], onDelete: Cascade)
  chainRootAtGen  String   // The chain root the DNA was derived from
  dnaJson         Json     // The full StrategyDNA blob
  generatedAt     DateTime @default(now()) @db.Timestamptz(6)
  @@map("strategy_dnas")
}

model Regime {
  id             String   @id      // e.g. "gfc-2008", "covid-2020"
  name           String
  description    String
  paramsJson     Json
  curated        Boolean  @default(true)
  createdAt      DateTime @default(now()) @db.Timestamptz(6)
  @@map("regimes")
}

model StressReport {
  id              String   @id @default(cuid())
  traderId        String
  trader          TraderProfile @relation(fields: [traderId], references: [id], onDelete: Cascade)
  regimeId        String
  regime          Regime @relation(fields: [regimeId], references: [id])
  chainRootAtRun  String   // Pin the chain root so we know what version was tested
  resultsJson     Json     // Aggregate metrics + small sample of paths
  pathCount       Int
  generatedAt     DateTime @default(now()) @db.Timestamptz(6)
  @@unique([traderId, regimeId, chainRootAtRun])
  @@map("stress_reports")
}
```

## Engine endpoints

- `POST /stress/dna/{trader_slug}` — re-derive StrategyDNA from the current chain. Idempotent, cached by chain root.
- `POST /stress/run` — body: `{trader_slug, regime_id, path_count, backend}`. Runs the sim, persists a StressReport, returns the report ID. Cached per (root, regime). Behavioral backend is sync; agentic backend returns a job ID + polled separately.
- `GET /stress/report/{id}` — fetch a previously generated report.
- `GET /stress/regimes` — list available regimes.

## Cost model

Behavioral simulator: ~$0 (pure compute). A 1000-path run on a moderate trader (300 trades, 1 year of daily data) is a few seconds on the engine box.

Agentic simulator: dependent on LLM choice and path count. Rough sizing — 50 paths × 250 trading days × ~500 tokens/day at Claude Sonnet 4.7 pricing ≈ $5/trader/regime. Cache aggressively (one run per chain root); free re-views after that. Only offered as a premium / on-demand option, not on every page view.

Storage: each report is <100 KB. 1000 traders × 10 regimes = 1 GB. Trivial.

## Phasing

**5a — behavioral only (the YC-pitch version).** DNA extraction + 6 curated regimes + a single-path deterministic behavioral simulator (see [`docs/stress-lab.md`](stress-lab.md) for the canonical shipped behavior) + per-trader stress page + cached report storage. **Shipped.** Plus: Investor Persona Lens — four deterministic investor archetypes (Capital Preserver, Growth Seeker, Risk-Parity Allocator, Regime Skeptic) read the same cached report and emit a verdict each. The panel's *spread* is rendered as the headline signal; we never present a split as a recommendation. MiroFish-adjacent (multi-agent reading of one world state) but deterministic and financial.

**5b — agentic backend, adversarial agents, custom regime builder.** Once we have real users running 5a, decide whether 5b is worth the LLM spend. Likely yes for premium tier, no for everyone.

## Why this won't get built before Phase 4

- **Phase 4 (YC application + outreach + waitlist conversion) is the bottleneck.** Stress Lab is gold *for the application*; it's lead-in-the-bullet-points without users to show. Get users first.
- **The behavioral simulator's quality depends on having enough real trades to estimate the DNA from.** Demo data won't show off the feature; real traders with 6+ months of executions will.
- **Regulatory clarity matters.** Before this surface goes live with real traders' DNA, we want explicit "this is a forward-looking simulation, not investment advice" disclaimers reviewed by counsel. Easier when we have counsel engaged anyway (post-RIA-discussion).

## Decision criteria — when to actually start 5a

Trigger any one of:

1. We have 30+ real verified traders on the platform.
2. A YC partner explicitly asks "but what about a 2008 scenario?" during interviews.
3. A prospective investor LOI is gated on "risk modeling beyond historical Sharpe."
4. A competitor (Interactive Advisors, Darwinex US entry) ships scenario testing.

Until then, the spec sits here.

## Risks and mitigations specific to 5

| Risk | Mitigation |
|---|---|
| Investors mistake simulation for prediction. | Plain-English disclaimer above every chart. Stronger than typical "past performance" boilerplate. Regulatory review before launch. |
| StrategyDNA misrepresents the trader's actual approach. | DNA explicitly captures *observable behavior only*. Trader can review and annotate. Annotations stored alongside but don't affect the sim. |
| Adversarial agents (5b) feel like accusing the trader of weakness. | Frame as resilience score, not vulnerability list. Trader-side toggle to opt out of adversarial testing entirely. |
| Cost blowout on agentic backend. | Aggressive caching, per-trader rate limits, premium-tier gating. Behavioral backend is always free. |
| Regime library skews bearish (every scenario is a crash). | Equal-weighted bull / sideways / vol-spike regimes. The point is "what's the shape under regimes you haven't seen," not "look how bad this looks in a crash." |
| Pivot risk — the agent-swarm tech becomes the platform's identity. | tim is and remains a marketplace. Stress Lab is a *feature*. Resist any pull to reposition the company as "AI for finance." |

## Why this isn't applied to investor matching

For the record, since the question that surfaced this spec:

- Matching is a ranking problem, not a simulation problem. The investor is in the room; agents discovering their preferences is solving the wrong puzzle.
- AI-steered allocation creates regulatory exposure (Reg BI / suitability) that the platform's marketplace structure was designed to avoid.
- The marketplace + filters already do ranking. The trust gap is "is this trader real," not "who is the right trader." The hash chain solves the former.

## What success looks like for 5a

A YC partner clicks "Stress test" on the demo trader page, picks "2008 GFC," and sees: a single deterministic equity path through the regime (the trader's behavior policy simulated day-by-day, with their actual recorded history overlaid), the worst-case drawdown number, a plain-English paragraph that reads naturally and conservatively, and a "compare to actual trader history" toggle. The whole interaction takes under 3 seconds and costs us nothing per click. They say "huh, nobody else does this." That's the moment.
