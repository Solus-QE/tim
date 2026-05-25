# @tim/engine

Python service for trade verification, IBKR integration, and performance
analytics. FastAPI HTTP surface + the cryptographic hash chain that backs
every trader profile.

## Why Python (and not the Next.js app)

- The IBKR Python ecosystem (`ib_insync`, `ibapi`) is materially better
  than the Node alternatives for an interactive trading API.
- Crypto / quant libs (numpy, pandas, opentimestamps) are Python-native.
- Isolates the long-running IBKR session from the web app's deploy cycle.

The engine is intentionally narrow: it does not handle auth, UI, payments,
billing, or email. The Next.js app does all of that and calls this service
for verification reads and (Phase 1+) IBKR operations.

## Layout

```
engine/
├── config.py            # env-driven settings
├── main.py              # FastAPI app + uvicorn entrypoint
├── verification/        # hash chain + OpenTimestamps anchoring
│   ├── hash_chain.py    # the load-bearing crypto primitive
│   └── anchor.py        # OTS wrapper (dev stub + prod path)
├── analytics/           # Sharpe, Sortino, max DD, win rate, etc.
├── db/                  # SQLAlchemy models mirroring Prisma schema
├── routes/              # FastAPI route modules
└── tools/               # one-shot scripts (seed_mock_trader)
tests/                   # pytest suite; hash chain tests are load-bearing
```

## Development

Prereqs: Python 3.11+, `uv`.

```bash
uv sync                  # install deps into .venv
pnpm dev:engine          # or: uv run uvicorn engine.main:app --reload
pnpm --filter @tim/engine test
pnpm --filter @tim/engine lint
pnpm --filter @tim/engine typecheck
```

## Seeding the demo trader

After Postgres is up and Prisma migrations have been applied:

```bash
pnpm seed:trader         # or: uv run python -m engine.tools.seed_mock_trader
```

The demo trader is clearly marked `is_demo_seed=True` in the DB; the web
app renders a prominent "DEMO" banner on their profile. We never present
fake performance as real.

## What's intentionally not built yet

- IBKR API session lifecycle (Phase 1)
- Real OpenTimestamps anchoring (off by default; flip `OTS_ANCHORING_ENABLED`)
- Trade mirroring engine (Phase 3, paper-only)
- Performance fee accrual + collection (post-license)
