---
name: add-engine-route
description: >-
  Use when adding or modifying a Python FastAPI route in the engine
  (apps/engine/engine/routes/) — a new endpoint under /verify, /chain,
  /mirror, /alpaca, /stress, or a new router. The engine-side counterpart to
  add-api-route. Encodes the read-only-vs-mutating split (require_engine_secret
  for mutations, rate_limit() + validate_trader_slug for public reads), the
  get_session() transaction-owner rule, the _get_or_run_report cache idiom,
  router registration in main.py, and the no-Postgres-in-CI reality that makes
  live verification the real test.
---

# Adding / changing an engine route

Routes live at `apps/engine/engine/routes/<name>.py`, one `APIRouter` per file.
The engine is **mostly stateless compute** with a deliberately small HTTP
surface (`docs/architecture.md` "Engine HTTP surface"). This is the Python
mirror of the **add-api-route** skill — but the guard model is different from
the web BFF, so don't port the web pattern verbatim.

Reference implementations: `verification.py` (public read, minimal),
`mirror.py` (public read + DB + Decimal), `chain.py` (mutating, shared-secret),
`stress.py` (public read + the cache/persist helpers).

## First decision: read-only or mutating?

| | Public read (`GET`, or read-only `POST`) | Mutating |
|---|---|---|
| Examples | `/verify`, `/mirror`, `/stress/*` | `/chain/build`, `/alpaca/import` |
| Guard | `rate_limit(...)` first | `require_engine_secret(authorization)` first |
| Caller | browser or anyone (the chain is public) | the web BFF only, carrying the shared secret |

Verification/mirror/stress are read-only **on purpose** — the chain is public,
so anything derived from it is too. A route that writes a trader's chain or
pulls from a broker is mutating and must take the secret. There is no
money-moving route, and you don't add one (CLAUDE.md guardrail).

## Skeleton — public read

```python
from typing import Annotated
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel
from sqlalchemy import select
from engine.db import TraderProfileRow, get_session
from engine.routes._rate_limit import rate_limit
from engine.routes._validate import validate_trader_slug

router = APIRouter(prefix="/example", tags=["example"])

class ExampleResponse(BaseModel):
    trader_slug: str
    # ...

@router.get("/{trader_slug}", response_model=ExampleResponse)
def example(request: Request, trader_slug: str) -> ExampleResponse:
    rate_limit(request, bucket="example:read", limit=120, window_s=60)  # 1st
    validate_trader_slug(trader_slug)                                    # 2nd
    with get_session() as session:
        trader = session.scalar(
            select(TraderProfileRow).where(TraderProfileRow.public_slug == trader_slug)
        )
        if trader is None:
            raise HTTPException(status_code=404, detail="trader not found")
        # ... read rows, capture any ORM attrs you need *inside* the block ...
    # pure compute on the captured data goes out here
    return ExampleResponse(trader_slug=trader_slug)
```

## Skeleton — mutating

```python
from typing import Annotated
from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel, Field
from engine.routes._auth import require_engine_secret

@router.post("/build", response_model=BuildResponse)
def build(body: BuildRequest, authorization: Annotated[str | None, Header()] = None):
    require_engine_secret(authorization)   # FIRST, before any work
    # ...
```

## Rules (engine-specific)

- **Guard first, every time.** Mutating: `require_engine_secret(authorization)`
  (constant-time `Bearer` compare in `_auth.py`) before anything. Public:
  `rate_limit(request, bucket=, limit=, window_s=)` with a per-route bucket
  string (`"stress:run"` vs `"stress:custom"`), then `validate_trader_slug` on
  any slug. FastAPI does **not** bound path params — an unchecked slug is a
  multi-MB string reaching Postgres.
- **`get_session()` owns the transaction.** Use `with get_session() as session:`
  — it commits on success, rolls back on error (`db/session.py`). **Do not call
  `session.commit()` in a handler** (a single committer avoids the double-commit
  the old stress cold path risked). Inside a `/stress/compare`-style loop, every
  regime persists atomically in the one transaction.
- **Read ORM attributes before the `with` block ends.** They expire on commit;
  reading `trader.performance_fee_share` after the block raises (see the
  `fee_share` capture in `mirror.py`). Do pure compute outside; touch the ORM
  inside.
- **Money is `Decimal`.** Coerce decimal inputs in Pydantic with a
  `field_validator(..., mode="before")` like `TradeInput._coerce_decimal` in
  `chain.py`. Never `float` for qty/price/USD — the hash chain serializes
  decimals by value and a float corrupts it.
- **Bound every list and field.** `Field(max_length=...)` on list inputs
  (`_MAX_CHAIN_BUILD_TRADES = 10_000`), `min_length/max_length` on strings,
  finite/`<=`/range checks on floats (see the NaN/Inf guards in `mirror.py`).
  The 8 MB body cap in `main.py` is the outer wall; per-field caps are the
  real limit.
- **Always set `response_model`.** Return a typed Pydantic model, not a bare
  dict, so the contract is explicit and validated.
- **No cookies cross this boundary.** CORS is `allow_credentials=False`,
  `allow_methods=["GET","POST"]` (`main.py`). The engine authenticates mutation
  with the shared secret, never a session. Don't read auth cookies here.
- **Reuse the cache helpers; don't reinvent them.** A new stress-style endpoint
  that runs+persists a report goes through `_resolve_dna_row` and
  `_get_or_run_report` in `stress.py` so the two endpoints can't drift on how a
  report is keyed, cached (version-namespaced `chainRootAtRun`), or raced
  (the `begin_nested()` SAVEPOINT + `IntegrityError` re-read). For a small PK
  use the local `_cuid()` helper.

## Register the router

In `engine/main.py`: add the module to the import line and a matching
`app.include_router(<module>.router)` in `create_app()`. A router that isn't
included serves nothing.

```python
from engine.routes import alpaca, chain, example, health, mirror, stress, verification
# ...
app.include_router(example.router)
```

Update the HTTP-surface table in `docs/architecture.md` and the routes table in
`docs/codebase-map.md` in the same commit (the architecture doc asks you to
keep it true when you add a route).

## Config fail-fast

Mutating routes depend on `ENGINE_SHARED_SECRET`; production also requires
`ENGINE_ALLOWED_ORIGINS`. `engine/config.py` and `main.py` fail fast in prod if
these are unset/dev — don't paper over that with a default.

## Tests + verification

- **Pure compute → unit test** in `apps/engine/tests/` (e.g. the chain, mirror,
  stress math). That's what CI actually runs.
- **Route security → `test_route_security.py`** (secret rejection,
  `validate_trader_slug` shape). Add cases there for a new guarded route.
- **The DB-touching request path is NOT covered by CI** — the engine job runs
  **without Postgres**. So `with get_session()` handlers are only exercised by
  running the app. Live-verify the endpoint against a running engine + web, and
  mind the local `:8765` vs `:8000` port trap — see the **verify-engine-page**
  skill. A quick check: `GET http://127.0.0.1:8765/health` returns JSON.
- Keep `pnpm lint` (Ruff) and `pnpm test` (pytest) green.

## Web side

Browsers never call the engine directly. Add a typed wrapper in
`apps/web/src/lib/engine.ts` (it attaches the shared secret for mutating calls
and a per-call timeout) and call it from a BFF route built per the
**add-api-route** skill. Never `fetch(ENGINE_URL...)` inline in a page or route.
