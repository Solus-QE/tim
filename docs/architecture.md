# tim — Architecture

Last updated: 2026-06-01.

> **Keep this true.** When you add a service, change auth, add or remove an
> engine route, or change the schema, update the relevant section here in the
> *same commit*. A stale architecture doc is worse than none — it sends the
> next reader (human or Claude) to re-read the whole codebase because they
> can't trust the map. Finer-grained "where does feature X live" detail lives
> in [codebase-map.md](codebase-map.md); this file is the shape and the *why*.

## One-paragraph summary

A monorepo with two services sharing one Postgres. The Next.js app
(`apps/web`) owns every user-facing surface and **all database writes**:
marketing, auth, marketplace, trader/investor profiles, dashboards, the admin
queue, and the `/api/*` server routes that act as a BFF in front of the
engine. The Python FastAPI engine (`apps/engine`) is mostly stateless compute:
it builds and verifies the cryptographic hash chain, runs the trade-mirroring
replay, imports executions from Alpaca, and runs the Stress Lab behavioral
simulator. Splitting them lets the engine run on a stable process with its own
lifecycle while the web app ships fast deploys; sharing one Postgres avoids
cross-database consistency problems in a financial product.

## Component diagram

```
                                   ┌─────────────────────────────────────┐
       Browser ──HTTPS───────────► │  Next.js 15 · App Router  (apps/web) │
                                   │  - Marketing, dashboards, marketplace│
                                   │  - Admin queue (/admin/*)            │
                                   │  - Auth: password + TOTP, signed     │
                                   │         cookie/session records,      │
                                   │         single-use magic links       │
                                   │  - /api/* server routes (BFF)        │
                                   │  - Prisma → Postgres (the only writer│
                                   │    of most tables)                   │
                                   └───────────────┬──────────────────────┘
                                                   │ HTTPS (internal),
                                                   │ mutating calls carry
                                                   │ ENGINE_SHARED_SECRET
                                                   ▼
                                   ┌─────────────────────────────────────┐
                                   │  Python 3.12 · FastAPI  (apps/engine)│
                                   │  - Hash chain build + verify         │
                                   │  - OpenTimestamps anchor (flag-gated)│
                                   │  - Trade-mirror replay               │
                                   │  - Alpaca import (mock default)      │
                                   │  - Stress Lab simulator + personas   │
                                   │  - SQLAlchemy → Postgres (mirrors the│
                                   │    Prisma schema; never migrates)    │
                                   └───────────────┬──────────────────────┘
                                                   │
                                   ┌───────────────▼──────────────────────┐
                                   │  PostgreSQL 16                        │
                                   │  - Prisma-owned schema + migrations   │
                                   │  - Local: Docker; deploy: Neon (plan) │
                                   └───────────────────────────────────────┘

   External (current vs planned):
     - Resend ............ magic-link / verification email delivery (live, optional)
     - Alpaca ............ execution import via Trading API REST (read-only, optional)
     - Alpaca data ....... market data for paper desk pricing (mock default, optional)
     - OpenTimestamps .... Bitcoin anchoring of chain roots (flag-gated)
     - Parallel Markets .. accredited-investor KYC          (planned)
     - DocuSign .......... letters of intent / IMAs         (planned)
```

## Why two services

Note: the broker integration is **not** one of the reasons. Alpaca is a plain
HTTPS REST API (Trading API), equally callable from Node — it does not pull us
toward Python. The two real reasons are:

1. **The crypto and analytics code is Python-native.** `hashlib`, numpy, and
   the OpenTimestamps client are all Python. Porting them to TS would be
   wheel-reinvention, and the hash chain is the load-bearing trust primitive —
   we want it in the ecosystem with the mature libraries.
2. **The engine has a different deploy lifecycle than the web app.** A
   marketing copy change should redeploy the Next app in seconds without
   interrupting a running batch verification or anchor job. The engine runs as
   a stable, longer-lived process; the web app ships fast, frequent deploys.

We do not split further. Auth, billing, marketplace queries, and every DB
write live in the Next app. Two services is the minimum that works; more would
add ops weight without proportional value.

## Why one Postgres

Eventual consistency between two databases would be a nightmare for a
financial product. One Postgres, two ORMs:

- **Prisma** (TypeScript) owns the schema and migrations.
  `packages/db/prisma/schema.prisma` is the source of truth.
- **SQLAlchemy** (Python) *mirrors* the schema in
  `apps/engine/engine/db/models.py`. The Python service never runs migrations;
  it only reads and writes tables Prisma created.

When the schema changes, both files change in the same commit. There is no
codegen pipeline — the schemas are small enough to hand-mirror, and we want
every field to be a deliberate decision in both languages. (This is exactly
the kind of change the "change DB schema" skill exists to keep in lockstep.)

## Auth & sessions

There is **no external auth provider** (no Clerk, no Auth0, no NextAuth). Auth
is custom and lives in focused files under `apps/web/src/lib/`:

- **`auth-secret.ts`** — central `AUTH_SECRET` resolver; required ≥32 chars in
  production (fail-fast). Session cookies, magic links, password-adjacent 2FA
  encryption all derive from this one canonical secret.
- **`auth.ts`** — session cookies plus server-side session records. An
  HMAC-SHA256-signed cookie named `__Host-tim_session` in production
  (`tim_session` in dev so `http://localhost` works) carries
  `v3.<sessionId>.<randomSecret>.<sig>`. Postgres stores only
  SHA-256(randomSecret) in `user_sessions`; expiry and revocation are enforced
  server-side, and logout marks the row revoked. Exposes `getSession()` /
  `requireSession()` / `requireAdmin()` (admin failure renders 404, not 403,
  so `/admin` is invisible to non-admins) and `upsertUser()` (email is the
  natural key; an email matching `ADMIN_EMAIL` is auto-promoted to `admin`).
- **`password.ts`** — password hashing and verification. Uses scrypt with a
  per-user random salt, a 12-character minimum, a 128-character cap, and dummy
  hash work on missing users / unset passwords to reduce timing signal.
- **`totp.ts`** — authenticator-app 2FA. Generates base32 TOTP secrets,
  encrypts them with AES-256-GCM under an `AUTH_SECRET`-derived key, verifies
  six-digit TOTP codes, and stores `lastUsedCounter` to block replay.
- **`magic-link.ts`** — sign-in tokens. HMAC-signed `v1.<emailB64>.<role>.<issuedAt>.<sig>`,
  15-minute TTL, future-issue rejection, single-use via a Postgres insert into
  `magic_link_consumed` keyed by `SHA-256(signature)`. Redemption verifies the
  token first, then writes the consumed marker and upserts the user in one
  Prisma transaction so replay fails across restarts and scaled web instances.
  Delivery cascade: Resend REST API (if `RESEND_API_KEY`+`MAIL_FROM`) →
  generic webhook (if `MAGIC_LINK_WEBHOOK_URL`) → dev-console log. Production
  **never** logs the link. Magic links now serve account verification and
  recovery; normal access is email/password, with TOTP when enabled.

Direct (no password, no magic-link) sign-in remains only as a dev/demo escape
hatch and is locked off in production unless `ALLOW_DIRECT_SIGNIN=1`.

> Note: `User.clerkId` is a **vestigial** column from the original Clerk-based
> design. It is now filled with a synthetic value (`email:<addr>` for real
> users, `demo_clerk_id_*` for seeds) purely to satisfy its `@unique`
> constraint. The schema comment calling it "Linked 1:1 with Clerk" is stale.
> It's a rename candidate, not a live integration.

## Engine HTTP surface

The engine exposes a deliberately small surface. Read-only routes are public
(but rate-limited); **mutating routes require the `ENGINE_SHARED_SECRET`
header**, compared in constant time (`routes/_auth.py`).

| Method | Path | Purpose | Auth |
|---|---|---|---|
| GET  | `/health`            | Liveness/version probe                              | public |
| GET  | `/verify/{slug}`     | Rebuild the chain from Postgres and verify it       | public, read-only |
| POST | `/chain/build`       | (Re)build a trader's hash chain from trade rows     | **shared secret** |
| GET  | `/mirror/{slug}`     | Trade-mirroring replay simulation                   | public, read-only |
| POST | `/alpaca/import`     | Pull executions from Alpaca (mock/paper backend)    | **shared secret** |
| GET  | `/stress/regimes`    | List the curated regime library                     | public, rate-limited |
| POST | `/stress/run`        | Run (or cache-hit) one regime + Investor Persona Lens | public, rate-limited |
| POST | `/stress/compare`    | Run many regimes in one call, ranked + overlaid     | public, rate-limited |
| POST | `/stress/interview`  | Ask the behavioral policy about a hypothetical day  | public, rate-limited |
| POST | `/paper/order`       | Place a paper desk market/limit order (Alpaca-data-priced, + slippage + liquidity guardrail) + mirror it | **shared secret** |
| POST | `/paper/sweep`       | Fill resting paper limit orders against live quotes (the sweep worker) | **shared secret** |
| POST | `/paper/quotes`      | Live Alpaca-data snapshots to mark paper positions (real-time PnL)         | **shared secret** |
| POST | `/paper/equity-curve`| Dynamic, evenly-spaced equity curve from historical bars (per account)     | **shared secret** |

App setup (`engine/main.py`): an 8 MB request-body cap middleware, a CORS
allow-list built from `ENGINE_ALLOWED_ORIGINS` (fail-closed in production), and
`allow_credentials=False` — no cookies cross this boundary.

## Security boundary (summary)

The full posture lives in [security.md](security.md). The architectural
shape:

- **Web `/api/*` routes** each run: same-origin (CSRF) check → rate limit →
  session/admin guard → Zod validation (with slug/cuid regexes) → engine calls
  via a timeout-wrapped fetch. Admin actions write an append-only `admin_audit`
  row in the same transaction as the change.
- **Engine** trusts only the shared secret for mutation, fails fast in
  production if the secret or CORS origins are unset, and caps body size.
- Verification, mirror, and stress are all **read-only** over the chain. The
  hash chain is never written by anything except the chain-build path.

## Data model

Defined once in `packages/db/prisma/schema.prisma`, mirrored in
`apps/engine/engine/db/models.py`. Grouped by concern:

- **Core:** `User` (role enum trader/investor/admin; password hash and email
  verification state; `clerkId` vestigial — see Auth above),
  `UserSession` (revocable DB sessions), `TotpCredential` (encrypted TOTP
  secret + replay counter), `MagicLinkConsumed` (persistent magic-link replay
  guard).
- **Trader:** `TraderProfile` (status: draft → pending_verification → verified
  / paused / rejected; `isDemoSeed`; `performanceFeeShare`), `Trade` (the
  append-only chain — `chainIndex`, `hash`, `prevHash`, `Decimal` qty/price,
  `alpacaExecId`), `VerificationAnchor` (OpenTimestamps proof over a chain-root
  range), `PerformanceSnapshot` (daily derived metrics).
- **Investor:** `InvestorProfile` (accredited status + Parallel Markets ref),
  `WatchlistItem` (low-friction bookmark).
- **Marketplace:** `AllocationIntent` (interest → loi_requested → loi_signed →
  withdrawn; `active`/`closed` reserved for post-license), `LetterOfIntent`.
- **Stress Lab:** `StrategyDNA` (behavior fingerprint, keyed by chain root),
  `Regime` (curated market regime params), `StressReport` (cached sim result,
  unique by `(traderId, regimeId, chainRootAtRun)`).
- **Funnel:** `EmailSubscription` (pre-signup waitlist, upserts on email),
  `ContactMessage` (append-only inbound messages from the waitlist/contact
  form, topic-routed: general/privacy/legal/accessibility/regulatory).
- **Audit:** `AdminAudit` (append-only; FK-less `adminUserId` + email snapshot
  so the trail survives user deletion).

All money/quantity columns are `Decimal`, never float. The hash chain depends
on this.

## Module map

High level; for the full file-by-file map see [codebase-map.md](codebase-map.md).

| Concern | Location |
|---|---|
| Schema (source of truth) | `packages/db/prisma/schema.prisma` |
| SQLAlchemy mirror | `apps/engine/engine/db/models.py` |
| Prisma client singleton | `packages/db/src/client.ts` |
| Verification crypto (load-bearing) | `apps/engine/engine/verification/hash_chain.py` |
| OpenTimestamps wrapper | `apps/engine/engine/verification/anchor.py` |
| Trade-mirror math | `apps/engine/engine/mirror/replay.py` |
| Stress Lab | `apps/engine/engine/stress/` (`dna`, `paths`, `policy`, `simulator`, `personas`) |
| Alpaca client (mock/paper) | `apps/engine/engine/alpaca/client.py` |
| Engine HTTP routes | `apps/engine/engine/routes/` |
| Engine config + secret guard | `apps/engine/engine/config.py` |
| Auth (sessions, passwords, TOTP, magic links, secret) | `apps/web/src/lib/{auth,password,totp,magic-link,auth-secret}.ts` |
| Engine fetch wrapper (timeouts) | `apps/web/src/lib/engine.ts` |
| Security helpers | `apps/web/src/lib/{csrf,rate-limit,route-guards}.ts` |
| Web BFF routes | `apps/web/src/app/api/` |
| Public trader profile | `apps/web/src/app/t/[slug]/page.tsx` |
| Verify page | `apps/web/src/app/verify/[slug]/page.tsx` |
| Mirror dashboard | `apps/web/src/app/dashboard/mirror/[traderSlug]/page.tsx` |
| Stress pages | `apps/web/src/app/t/[slug]/stress/{page,compare/page}.tsx` |
| Admin queue | `apps/web/src/app/admin/` |
| UI primitives / domain components | `apps/web/src/components/{ui,}/` |

## Data flow: rendering a verified trader profile

1. Browser → `apps/web` → `app/t/[slug]/page.tsx` (server component).
2. The server component reads trader + latest snapshot + latest anchor from
   Postgres via Prisma, then calls `engine.verifyTrader(slug)` over HTTP
   (timeout-wrapped).
3. The engine re-reads the trader's trades via SQLAlchemy, rebuilds the hash
   chain in memory, compares to stored hashes, and returns a `VerifyResponse`
   (status + trades + root + anchor).
4. The page renders the header/strategy (Prisma read), metrics (snapshot row),
   the equity curve (rebuilt from the engine's trade list), and a verification
   badge driven by the engine's `is_valid`.

Verification goes *through the engine* on purpose: it's an independent
confirmation. A bug in the Python hash chain is one bug; a TS reimplementation
we'd have to keep identical would be two.

## Deploy targets (planned)

- `apps/web` → **Vercel** (preview deploys per PR, prod on `main`)
- `apps/engine` → **Fly.io** (Dockerfile build)
- Postgres → **Neon** (branched per Vercel preview); local dev is Docker
  (`infra/docker-compose.yml`)
- Email → **Resend** (already wired for magic links / verification)
- Redis → **Upstash** (when the in-process rate limiter needs to be shared)
- Background jobs → **Inngest** (chain rebuild + anchor upgrade jobs)
- Object storage → **Cloudflare R2** (signed LOIs, KYC docs)

## What is intentionally not here yet

- A real Alpaca connection in the default path (the `mock` backend is the dev
  default; `paper` requires Alpaca API keys — see `docs/alpaca-setup.md`).
- The Alpaca Broker API managed-SMA integration (opening investor sub-accounts
  under the RIA and mirroring trades into them) — that's the post-license
  direction, not built yet. The seam-by-seam plan for that switch lives in
  [transition-to-live.md](transition-to-live.md).
- Background job scheduling, accredited KYC (Parallel Markets), e-signature
  (DocuSign), billing — all post-license or later-phase.
- Multi-broker support.
