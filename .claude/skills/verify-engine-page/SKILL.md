---
name: verify-engine-page
description: >-
  Use when running or manually verifying any engine-backed page of the web app
  locally — the trader profile's verify/mirror panels, /t/[slug]/stress, or
  /t/[slug]/stress/compare. Covers bringing web + engine up together and the
  local ENGINE_URL port mismatch (:8765 vs :8000) that makes these pages
  silently render their error branch ("Simulation failed", "Comparison
  unavailable", blank verify/mirror panels) instead of real data.
---

# Verifying an engine-backed page locally

The web app fetches the Python engine **server-side** when it renders
verification, mirror, and stress surfaces. If the engine isn't reachable at the
URL the web app expects, the page renders its error branch — which looks like a
bug in the page you're editing but is actually a connectivity problem.

## The trap (read this first)

- The local (untracked) `.env` sets `ENGINE_URL=http://localhost:8765`.
- But `apps/engine/package.json`'s `dev` script binds uvicorn to **`:8000`**
  (and `engine/main.py`'s `run()` default is also `:8000`).
- So a plain `pnpm dev` brings the engine up on `:8000` while the web app calls
  `:8765`. Every server-side fetch fails with `ECONNREFUSED` / `fetch failed`,
  and the affected pages render their error branch instead of data.

Symptoms that mean "engine unreachable," not "page broken":

- `/t/[slug]/stress` shows **"Simulation failed."**
- `/t/[slug]/stress/compare` shows **"Comparison unavailable."**
- The trader profile's verify badge / mirror panel render blank or errored.

## Do this

1. **Start the engine on the port `ENGINE_URL` names** (not the `pnpm dev`
   default):

   ```powershell
   cd apps/engine
   uv run uvicorn engine.main:app --host 127.0.0.1 --port 8765
   ```

   Use `127.0.0.1`, **not** `localhost` — on Windows `localhost` can resolve to
   IPv6 `::1` while uvicorn binds IPv4, which reproduces the same "connection
   refused" symptom even with the right port.

2. **Start the web app** (separately, so the engine keeps the port you chose):

   ```powershell
   pnpm dev:web
   ```

3. **Load the page and confirm real data**, not the error branch. A quick
   engine sanity check: `GET http://127.0.0.1:8765/health` should return JSON.

## Permanent fix (optional)

If you'd rather not remember this each time, align the two configs — but do it
deliberately, it's shared config:

- set `ENGINE_URL=http://127.0.0.1:8000` in `.env`, **or**
- change `apps/engine/package.json`'s `dev` script to `--port 8765`.

## Why live verification matters here

The engine's route handlers have **no DB-backed tests in CI** (the engine CI
job runs without Postgres). The pure functions (hash chain, mirror math, stress
policy, personas) are unit-tested, but the actual `/verify`, `/mirror`, and
`/stress/*` request paths that read Postgres are only exercised by running the
app. So loading the page locally is the real integration test — which is
exactly the moment this port mismatch bites.
