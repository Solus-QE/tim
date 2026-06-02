---
name: seed-demo-data
description: >-
  Use when adding, regenerating, or modifying seeded demo traders / demo data —
  editing the persona list, running pnpm seed:trader, or introducing any
  synthetic content into the app. Encodes the load-bearing rule that all seeded
  data carries is_demo_seed=True and renders the DEMO banner (we never present
  synthetic performance as real), plus how the deterministic seed script
  (apps/engine/engine/tools/seed_mock_trader.py) builds a real, verifiable hash
  chain over synthetic trades.
---

# Seeding / labeling demo data

The marketplace and trader profile are our most-shown surfaces, so they need
realistic content. We seed synthetic traders — but **every seed is labeled**.
Trust is the product; synthetic performance presented as real would break the
whole thesis. This is both the "how" and the non-negotiable "label it" rule.

## The rule that matters most

Seeded traders carry `is_demo_seed=True` (Prisma `isDemoSeed`) and the UI renders
the `DemoSeedBanner` on **every** surface that shows them. Real onboarded traders
are `isDemoSeed=false`. Never flip a demo to look real (CLAUDE.md hard no).

## Where it lives

`apps/engine/engine/tools/seed_mock_trader.py`:
- `PERSONAS` — the tuple of demo trader specs (`Persona` dataclass).
- `generate_trades(persona)` — deterministic track record from `persona.rng_seed`.
- `seed_persona(persona, rebuild)` — writes user + profile + trades + snapshot +
  anchor in one `get_session()` transaction.
- `_BASE_PRICES` — per-symbol starting prices (arbitrary, not market data).

Run it via the root script:

```powershell
pnpm seed:trader                         # seed any persona not yet present
pnpm seed:trader -- --rebuild            # wipe trades/snapshots/anchors + regenerate all
pnpm seed:trader -- --only demo-quantflow  # one persona
```

(`pnpm seed:trader` is `pnpm --filter=@tim/engine run seed:trader`; it loads the
root `.env` so `DATABASE_URL` is set.)

## How a seed is built (and why it's honest)

Fixed `rng_seed` → deterministic synthetic trades → a **real** `build_chain`
over them → a **real** `anchor_root`. The chain is genuinely verifiable at
`/verify/<slug>`; only the trades are synthetic. The profile is created with
`status=VERIFIED`, `is_demo_seed=True`, a synthetic user
(`<slug>@tim.local`, `clerk_id=demo_clerk_id_*`), and the synthetic-data
disclaimer appended to `strategy_description`. That combination — real chain,
labeled synthetic trades — is the point.

## Steps to add a demo persona

1. Append a `Persona(...)` to `PERSONAS` with a **unique** `slug` (`demo-<name>`)
   and a **unique** `rng_seed`, plus `universe`, win/loss calibration, position
   sizes, and `performance_fee_share`.
2. **Every symbol in `universe` must have a `_BASE_PRICES` entry** — a missing
   one is a `KeyError` at generation.
3. **Money is `Decimal`.** `performance_fee_share` is `Decimal("0.20")`; position
   sizes are ints lifted to `Decimal`. Never `float` — the hash chain serializes
   decimals by value and a float would corrupt verification.
4. Run `pnpm seed:trader -- --only demo-<name>` (or `--rebuild` to regenerate
   everything). Same seed → same chain root, every run.

## Labeling invariants (don't break)

- `is_demo_seed=True` on every seeded `TraderProfileRow`. The UI gates
  `DemoSeedBanner` on `trader.isDemoSeed` across the profile
  (`t/[slug]/page.tsx`), stress (`t/[slug]/stress/page.tsx`), stress-compare,
  `trader-card`, and the leaderboard. If you add a new surface that renders a
  trader, mount the banner there too.
- The admin approval queue filters demo **out** (`where: { isDemoSeed: false }`
  in `admin/traders/page.tsx`) — a demo trader must never enter the approval
  flow.
- The marketplace `hideDemo` filter (`lib/traders.ts`) and real onboarding
  (`api/trader/onboard` sets `isDemoSeed: false`) both depend on the flag being
  correct.

## Determinism + idempotence

- Re-running without `--rebuild` is a no-op once trades exist (it checks for an
  existing trade row). `--rebuild` deletes trades/snapshots/anchors and
  regenerates from the fixed seed, so the root is stable.
- If you change `generate_trades` (or the chain's `canonical_repr`), the root
  **will** change — expect that and re-seed with `--rebuild`.

## Don't

- Don't set `is_demo_seed=false` (or drop the banner) to make a demo look real.
- Don't seed real-looking traders through the web onboarding path — that's for
  real traders and defaults to `pending_verification` with `isDemoSeed=false`
  (the admin queue exists precisely so user-onboarded traders aren't
  auto-verified; CLAUDE.md guardrail).
- Schema changes to `TraderProfile` / `Trade` are a **change-db-schema** task
  (Prisma source of truth, SQLAlchemy mirror in the same commit).

## Verify

`pnpm seed:trader` prints `trades`, `return`, and `root` per persona. Then load
`/t/demo-<name>` and confirm the DEMO banner renders, and `/verify/<slug>`
confirms the chain. Bring web + engine up correctly first (the `:8765` vs `:8000`
trap) — see the **verify-engine-page** skill.
