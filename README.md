# Sisul

> _Codebase codename: `tim`. The product brand is **Sisul**; the package
> namespace (`@tim/*`), repo paths, session cookie, and internal crypto tags
> keep the original `tim` name and are load-bearing — do not blanket-rename._

> A US capital marketplace connecting profitable algorithmic traders with
> accredited investors. Track records are verified cryptographically — a
> tamper-evident hash chain built over trades pulled read-only from the
> trader's broker (e.g. Alpaca) and anchored to Bitcoin via OpenTimestamps.
> Investor capital stays in the investor's own separately managed account and
> mirrors the trader in real time. Performance fees only.

**Status:** Pre-launch, pre-license. The verification engine, marketplace,
dashboards, trade-mirror simulation, paper-trading sim, Stress Lab, and admin
queue are all live; the legal gate (RIA licensure) is what's pending. Not
currently a registered investment adviser. Not currently accepting capital or
moving real money. See [`docs/regulatory.md`](docs/regulatory.md) for the full
picture.

---

## What this repo is

A monorepo with two services and one Postgres:

- **`apps/web`** — Next.js 15 + TypeScript. Marketing site, marketplace,
  trader profiles, verification page, subscribe API.
- **`apps/engine`** — Python 3.12 + FastAPI. Cryptographic chain
  verification, performance analytics, Alpaca integration (Phase 1).
- **`packages/db`** — Prisma schema (the source of truth) + typed client.

Read [`docs/architecture.md`](docs/architecture.md) for the why.

## Quickstart

Prereqs: Node 20+, pnpm 11+, Python 3.11+, [uv](https://docs.astral.sh/uv/),
PostgreSQL 16 (locally via Docker or a hosted dev DB).

If `3000` or `8000` are already taken on your machine, set `PORT`,
`ENGINE_PORT`, `NEXT_PUBLIC_APP_URL`, and `ENGINE_URL` in the root `.env`
before running the setup/dev commands.

```bash
# 1. Install all deps
pnpm install
cd apps/engine && uv sync && cd ../..

# 2. Bring up Postgres (skip if you already have one)
docker compose -f infra/docker-compose.yml up -d

# 3. One-shot setup: copies .env, pushes schema, seeds demo trader
pnpm setup

# 4. Run both services
pnpm dev
```

You should now see:
- Next.js at http://localhost:3000
- Python engine at http://localhost:8000 (try `/health`)
- Demo trader profile at http://localhost:3000/t/demo-quantflow

### If a dev server was already running

`pnpm dev` reads `DATABASE_URL` from the root `.env` via `dotenv-cli`. If
you had a dev server running before `.env` existed, **stop it (Ctrl-C)
and restart with `pnpm dev`**, otherwise it will keep using the env it
started with and Prisma queries will fail with "Environment variable not
found: DATABASE_URL".

## Repository layout

```
tim/
├── apps/
│   ├── web/                  # Next.js 15
│   │   ├── src/app/          # App Router pages + API routes
│   │   ├── src/components/   # UI primitives + domain components
│   │   └── src/lib/          # db, engine HTTP client, utils
│   └── engine/               # Python FastAPI
│       ├── engine/
│       │   ├── verification/ # hash chain + OpenTimestamps
│       │   ├── analytics/    # Sharpe, Sortino, max DD
│       │   ├── routes/       # FastAPI route modules
│       │   ├── db/           # SQLAlchemy mirror of Prisma schema
│       │   └── tools/        # one-shot scripts (seed_mock_trader)
│       └── tests/
├── packages/
│   └── db/                   # Prisma schema + client
├── docs/
│   ├── architecture.md       # how the system is wired
│   ├── regulatory.md         # what we can/can't do pre-license
│   ├── competitive.md        # the YC moat slide, with sources
│   └── yc-pitch.md           # the application draft
└── infra/                    # Dockerfiles, deploy config (Phase 1)
```

## Common commands

```bash
pnpm dev                # both services
pnpm dev:web            # web only
pnpm dev:engine         # engine only
pnpm typecheck          # all TS workspaces
pnpm test               # all tests (engine has the load-bearing suite)
pnpm db:studio          # browse the DB via Prisma Studio
pnpm seed:trader        # (re)seed the demo trader

# Engine-only
cd apps/engine
uv run pytest           # 31 tests, all crypto invariants
uv run ruff check engine
uv run pyright
```

## What is built right now

- Cryptographic SHA-256 hash chain over trader trades, with full test
  coverage proving tamper detection (see `apps/engine/tests/test_hash_chain.py`).
- OpenTimestamps anchor wrapper (Bitcoin commitment via the OTS calendar;
  dev mode uses a stub so we can work offline).
- Performance analytics: total return, Sharpe, Sortino, max drawdown,
  win rate, equity curve reconstruction via FIFO matching.
- Prisma schema covering users, trader profiles, investor profiles,
  trades, anchors, snapshots, allocation intents, LOIs, magic-link
  replay guards, admin audit rows, and the email waitlist.
- Next.js marketing site: landing, how-it-works, /t/[slug] trader
  profile, /verify/[slug] proof page, /legal/regulatory disclosure.
- Email waitlist API and form (saves to Postgres).
- Seed script generating multi-persona demo traders with full hash chains
  and snapshots. Clearly labeled DEMO in the UI.
- Alpaca integration: engine `MockAlpacaClient` (default, works with no
  credentials, deterministic per account) plus an `AlpacaHTTPClient` that
  reads the Alpaca Trading API over HTTPS (via `httpx`) for the `paper`
  and `live` backends. The import path is read-only; the only write is a
  market order on the **paper** Trading API used by the paper-trading sim
  (refused on `live`). Onboarding pulls trades from Alpaca only — no
  user-pasted CSV path, because that would defeat the verification thesis.
  See `docs/alpaca-setup.md`.
- Trade-mirroring simulation: engine `/mirror/{slug}` replay, web
  `/dashboard/mirror` side-by-side dashboard, subscribe action.
- Paper-trading simulation: a clearly-labeled PAPER mirror of the
  post-license managed-SMA mechanic — a trader places paper orders on their
  desk (`/dashboard/paper`) and every investor mirror receives a
  proportionally-scaled fill. Positions, cash, equity, and PnL are derived
  from the fill ledger, never stored.
- Hardened custom auth: email/password, authenticator-app 2FA (TOTP),
  HMAC-signed cookies backed by revocable `user_sessions`, and
  Postgres-backed single-use magic links. No third-party auth provider.
- Admin queue at `/admin/traders` for approving new traders.
- Stress Lab v2: StrategyDNA + curated market regimes + deterministic
  single-path behavioral simulator at `/t/[slug]/stress`. Reports are
  cached by `(trader, regime, chain_root)`. Includes the **Investor
  Persona Lens** — four deterministic investor archetypes (Capital
  Preserver, Growth Seeker, Risk-Parity Allocator, Regime Skeptic) each
  read the same StressResult and emit a verdict. The panel's *spread*
  is shown as the headline signal; a split is never presented as a
  recommendation. MiroFish-adjacent multi-agent reading; no LLM, fully
  reproducible.

## What is not built yet

- Accredited-investor verification via Parallel Markets (Phase 2)
- LOI signing via DocuSign (Phase 2)
- Background jobs for chain rebuild + anchoring (Phase 3+)
- Anything that moves real money (gated by RIA licensure)

## Reading order if you're new

1. [`docs/roadmap.md`](docs/roadmap.md) — the full plan (Phases 0–5, including the Stress Lab spec)
2. [`docs/architecture.md`](docs/architecture.md) — what's wired to what
3. [`docs/regulatory.md`](docs/regulatory.md) — what is legal pre-launch
4. [`docs/competitive.md`](docs/competitive.md) — the gap we exploit
5. [`docs/yc-pitch.md`](docs/yc-pitch.md) — application draft
6. [`apps/engine/engine/verification/hash_chain.py`](apps/engine/engine/verification/hash_chain.py) — the trust core
7. [`apps/engine/tests/test_hash_chain.py`](apps/engine/tests/test_hash_chain.py) — the proof it works
8. [`apps/web/src/app/t/[slug]/page.tsx`](apps/web/src/app/t/[slug]/page.tsx) — what an investor sees

## License

UNLICENSED. All rights reserved. This repository is private to the tim
team. Do not distribute.
