# tim — Architecture

Last updated: 2026-05-25

## One-paragraph summary

A monorepo with two services that share one Postgres database. The Next.js
app (`apps/web`) handles every user-facing surface: marketing, auth,
marketplace, profiles, dashboards, billing. The Python FastAPI engine
(`apps/engine`) handles the IBKR trading interface, cryptographic chain
verification, and performance analytics. Splitting them lets the trade
engine run on a stable process with its own lifecycle while the web app
ships fast deploys.

## Component diagram

```
                                       ┌──────────────────────────┐
       Browser  ──HTTPS──────────────► │  Vercel · Next.js (web)  │
                                       │  - Marketing, dashboards │
                                       │  - Auth (Clerk)          │
                                       │  - Marketplace UI        │
                                       │  - /api/* server routes  │
                                       │  - Prisma → Postgres     │
                                       └────────┬─────────────────┘
                                                │
                                                │ HTTPS (internal)
                                                ▼
                                       ┌──────────────────────────┐
                                       │  Fly.io · Python (engine)│
                                       │  - FastAPI               │
                                       │  - Hash chain + anchor   │
                                       │  - IBKR session (Phase 1)│
                                       │  - Analytics             │
                                       │  - SQLAlchemy → Postgres │
                                       └────────┬─────────────────┘
                                                │
                                       ┌────────▼─────────────────┐
                                       │  Postgres 16 (Neon)      │
                                       │  - Prisma-owned schema   │
                                       └──────────────────────────┘

                                       ┌──────────────────────────┐
                                       │  External (Phase 1+)     │
                                       │  - IBKR Client Portal    │
                                       │  - Parallel Markets KYC  │
                                       │  - DocuSign LOIs         │
                                       │  - OpenTimestamps cal.   │
                                       │  - Bitcoin (via OTS)     │
                                       └──────────────────────────┘
```

## Why two services

Three reasons:

1. **The IBKR Python ecosystem is materially better.** `ib_insync` and the
   official `ibapi` are battle-tested and well-documented. Their Node
   equivalents are thin wrappers. For trading code, we want the better
   ecosystem.
2. **The engine has a different lifecycle than the web app.** When the
   marketing copy changes, the Next.js app redeploys in seconds. We do not
   want every UI deploy to interrupt an open IBKR socket or a running
   batch verification.
3. **The crypto and analytics code is Python-native.** numpy, pandas, and
   the OpenTimestamps client are all Python. Porting them to TS would be
   wheel-reinvention.

We do not split further — auth, billing, marketplace queries, etc. all
live in the Next app. Two services is the minimum that works; more would
add ops weight without proportional value.

## Why one Postgres

Eventual consistency between two databases would be a nightmare for a
financial product. One Postgres, two ORMs:

- **Prisma** in TypeScript owns the schema and the migrations. Everything
  in `packages/db/prisma/schema.prisma` is the source of truth.
- **SQLAlchemy** in Python mirrors the schema in
  `apps/engine/engine/db/models.py`. The Python service does not run
  migrations; it only reads and writes the tables Prisma created.

When the schema changes, both files change in the same commit. There is
no codegen pipeline because the schemas are small enough to hand-mirror
and we want every field to be a deliberate decision in both languages.

## Module map

| Concern | Location |
|---|---|
| Schema | `packages/db/prisma/schema.prisma` |
| Prisma client | `packages/db/src/client.ts` (singleton via globalThis) |
| Verification crypto | `apps/engine/engine/verification/hash_chain.py` |
| OpenTimestamps wrapper | `apps/engine/engine/verification/anchor.py` |
| Performance analytics | `apps/engine/engine/analytics/performance.py` |
| Engine HTTP surface | `apps/engine/engine/routes/` |
| Mock-trader seed | `apps/engine/engine/tools/seed_mock_trader.py` |
| Landing + how-it-works | `apps/web/src/app/(marketing)/` |
| Trader profile | `apps/web/src/app/t/[slug]/page.tsx` |
| Verification page | `apps/web/src/app/verify/[slug]/page.tsx` |
| Subscribe API | `apps/web/src/app/api/subscribe/route.ts` |
| UI primitives | `apps/web/src/components/ui/` |
| Domain components | `apps/web/src/components/` (verification-badge, performance-chart, …) |

## Data flow: rendering a verified trader profile

1. Browser → `apps/web` → `app/t/[slug]/page.tsx` (server component).
2. Server component:
   a. Reads trader + latest snapshot + latest anchor from Postgres via Prisma.
   b. Calls `engine.verifyTrader(slug)` over HTTP.
3. Engine: re-reads the trader's trades from Postgres via SQLAlchemy,
   rebuilds the hash chain in memory, compares to stored hashes, returns
   a `VerifyResponse` (status + trades + root + anchor).
4. Server component renders the page with:
   - Trader header and strategy text (from Prisma read).
   - Performance metrics (from the snapshot row).
   - Equity curve (rebuilt client-side from the engine's trade list).
   - Verification badge driven by the engine's `is_valid`.

The reason verification goes through the engine instead of the web app
reading hashes directly: it's an independent confirmation. A bug in the
hash-chain Python is one bug. A bug we'd then have to reimplement
identically in TS would be two bugs.

## Deploy targets (planned)

- `apps/web` → **Vercel** (preview deploys per PR, prod on `main`)
- `apps/engine` → **Fly.io** (Dockerfile build, one machine in `iad`)
- Postgres → **Neon** (branched per Vercel preview)
- Redis → **Upstash** (Phase 1, for real-time IBKR trade events)
- Background jobs → **Inngest** (Phase 1, for chain rebuild + anchor jobs)
- Auth → **Clerk** (already integrated as scaffolding)
- Object storage → **Cloudflare R2** (Phase 2, for signed LOIs and KYC docs)

## What is intentionally not here yet

- Real IBKR API connection (Phase 1; sandbox keys required)
- Background job scheduling (Phase 1)
- Email sending (Phase 2; Resend or Postmark)
- Billing (post-license)
- Multi-broker (Phase 7)
