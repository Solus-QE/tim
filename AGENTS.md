# Notes for future agent sessions

This file is mirrored byte-for-byte as `CLAUDE.md` and `AGENTS.md` so
Claude Code and Codex get the same project instructions. `CLAUDE.md` is
the canonical source: edit it first, then run `pnpm agent-docs:sync` to
regenerate `AGENTS.md`. `pnpm test` runs `pnpm agent-docs:check`, which
fails if the two files drift. Keep it short and load-bearing. The first
paragraph is the "if you read nothing else" summary.

## What this project is

**tim** is a pre-launch US marketplace connecting profitable algorithmic
traders with accredited investors. The platform mirrors trades across
Separately Managed Accounts (SMAs) under an RIA umbrella. Two services:
a Next.js 15 web app (`apps/web`) and a Python FastAPI engine
(`apps/engine`), sharing one Postgres via Prisma + SQLAlchemy. We are
pre-license — no real money moves, no real allocations execute. The hash
chain, marketplace, dashboards, mirror simulation, and admin queue are
all live; the legal gate is what's pending.

## Read first

In order, ideally:

1. **[`docs/roadmap.md`](docs/roadmap.md)** — the canonical plan. Phases
   0–5 including the Stress Lab spec. **This is the source of truth for
   what to build next.** If a user asks "what's the plan," this is it.
2. [`docs/architecture.md`](docs/architecture.md) — service map, the real
   auth model, the engine HTTP surface, the data model, why two services +
   one DB.
3. [`docs/codebase-map.md`](docs/codebase-map.md) — file-level map of where
   every feature lives. **Read this instead of re-scanning the tree when
   you come back cold.**
4. [`docs/regulatory.md`](docs/regulatory.md) — what we can and can't
   legally do pre-license. **Treat this as a hard constraint.**
5. [`docs/competitive.md`](docs/competitive.md) — who else exists, why
   they aren't us. Useful when a user asks about positioning.
6. [`docs/yc-pitch.md`](docs/yc-pitch.md) — draft application copy.

Topic deep-dives (read when you touch that area):
[`docs/security.md`](docs/security.md) (guards, auth, the route checklist),
[`docs/stress-lab.md`](docs/stress-lab.md) (the behavioral simulator),
[`docs/alpaca-setup.md`](docs/alpaca-setup.md) (paper-trading setup),
[`docs/transition-to-live.md`](docs/transition-to-live.md) (the post-license
paper→live / Broker-API seam-by-seam runbook),
[`docs/supervision.md`](docs/supervision.md) (the agentic trader-conduct
supervision layer — **specification only, unscheduled**; do not build
without one of its listed triggers),
[`docs/design.md`](docs/design.md) (the web design system — tokens, theming,
typography; read before restyling any UI).

Then if you're touching code:

7. `apps/engine/engine/verification/hash_chain.py` — the cryptographic
   core. **Load-bearing.** Every test in
   `apps/engine/tests/test_hash_chain.py` must keep passing.
8. `apps/engine/engine/mirror/replay.py` — the trade-mirroring math.
9. `apps/web/src/app/t/[slug]/page.tsx` — the public trader profile.
10. `apps/web/src/app/dashboard/mirror/[traderSlug]/page.tsx` — the
   side-by-side mirror dashboard (Phase 3 centerpiece).

There are also workflow skills in `.claude/skills/` (add-api-route,
add-engine-route, change-db-schema, add-stress-regime, add-investor-persona,
work-on-auth, seed-demo-data, verify-engine-page) that auto-surface for those
tasks, plus **beta-test** (`/beta-test <area>` or `/beta-test all`): an
agentic browser-testing harness with per-feature charters in
`.claude/skills/beta-test/charters/` that drives the running app via
chrome-devtools, never edits code, and writes reports to the gitignored
`beta-reports/`.

## What's already built (do not rebuild)

- Phase 0: monorepo, schema, hash chain, OpenTimestamps anchor, landing,
  trader profile, /verify page, FastAPI engine.
- Phase 1A–C: marketplace, leaderboard, FAQ, featured-traders teaser,
  SEO + OG images, hardened custom auth (email/password, authenticator-app 2FA,
  HMAC-signed cookies backed by revocable `user_sessions`, `AUTH_SECRET`,
  Postgres-backed single-use magic-link verification/recovery), dashboard, investor onboarding, trader onboarding
  (paper-first), express-interest with aggregate demand signal, watchlist
  (dashboard section + profile star), sitemap, robots.
- Contact messaging (2026-06-10): the waitlist form takes an optional
  topic + message (expandable on the landing form, always visible on
  `/contact`; legal pages deep-link with `?topic=`). Messages append to
  `contact_messages` (never a column on `email_subscriptions` — that
  upserts). Admin reads them at `/admin/messages` (topic filter +
  formula-defanged CSV export via shared `lib/csv.ts`).
- Phase 1 — Alpaca integration: engine `apps/engine/engine/alpaca/` with a
  `MockAlpacaClient` (default, works with no credentials, deterministic
  per account) and an `AlpacaHTTPClient` (httpx → Alpaca Trading API over
  HTTPS, read-only, for the paper/live backends). Engine route
  `POST /alpaca/import`. Web BFF `/api/trader/alpaca-preview`. Trader
  SIGNUP is **paper-first** (2026-06): `/dashboard/trader/onboarding`
  takes no broker credentials and creates a `draft` profile plus a paper
  desk immediately. Broker history attaches **only** via the Alpaca import
  path — the earlier CSV-paste path was removed because user-pasted trade
  lists defeat the verification thesis (a chain over data we didn't pull
  from a broker proves only that the trader pasted what they pasted, not
  that the trades happened). The deterministic `mock` backend handles the
  demo-without-credentials case. Setup walkthrough lives in
  `docs/alpaca-setup.md`.
- Phase 3: trade mirroring simulation (engine `/mirror/{slug}` + web
  `/dashboard/mirror`), Subscribe action, admin role + queue at
  `/admin/traders`. New traders start as `draft` (paper-first signup); the
  trader clicks "Submit for verification" on the dashboard
  (`POST /api/trader/submit-review`, draft/rejected →
  `pending_verification`) to enter the admin queue; approve/reject lives on
  both the queue rows and the trader detail page.
- Phase 5a (partial): Stress Lab — StrategyDNA + curated regimes +
  deterministic behavioral simulator + cached `stress_reports`. Plus
  **Investor Persona Lens**: four deterministic archetypes (Capital
  Preserver, Growth Seeker, Risk-Parity Allocator, Regime Skeptic)
  render verdicts on the same cached `StressResult`. Surfaced as a
  panel on `/t/[slug]/stress`. The spread itself is the headline; a
  split is never presented as a recommendation. MiroFish-adjacent —
  multi-agent *reading* of a shared world state, all deterministic,
  no LLM. Lives in `apps/engine/engine/stress/personas.py`. Plus a
  **multi-regime comparison** (`POST /stress/compare` →
  `/t/[slug]/stress/compare`: every regime overlaid on one progress
  axis + a ranked matrix) and an **investor-allocation overlay** on the
  single-regime page (the simulated curve scaled to the viewer's
  dollars — a pure linear scaling, since mirroring is exactly
  proportional). Both reuse the cached `stress_reports`; the
  run/compare cache+persist path is shared via `_get_or_run_report`.
- Paper-trading (Alpaca-data-priced desk + mirror, 2026-06-17 — current): a
  clearly-labeled **PAPER** simulation of the managed-SMA mechanic. A trader
  places **market or limit** orders on their desk (`/dashboard/paper`); every
  investor who opens a paper mirror (the "Mirror in paper" CTA on `/t/[slug]`)
  tracks a proportionally-scaled copy live. Orders are priced by **Alpaca**
  market data (`PAPER_PRICE_SOURCE=alpaca`) or a deterministic **mock**
  (default, zero setup) — never a broker order; **Alpaca is import-only now**
  (the paper-order-placement path was removed: one Alpaca key caps at one paper
  account, so it couldn't give every trader a desk). Engine `POST /paper/order`:
  a market order fills at the live quote + randomized 1-5bps **slippage**, with a
  day-volume **liquidity guardrail** and a **market-closed** check; a limit order
  rests and the **sweep** (`POST /paper/sweep` via `pnpm paper:sweep` →
  `/api/paper/sweep`, `CRON_SECRET`-guarded) fills it when the quote crosses.
  `POST /paper/quotes` marks positions at live quotes (real-time unrealized PnL).
  Web owns writes; concurrent desk orders serialize under a row lock
  (`SELECT ... FOR UPDATE`) with a funds/oversell re-check, and cancels +
  sweep-fills use status-guarded updates (no double-spend / double-fill).
  Positions/cash/equity/PnL are **derived** from the ledger
  (`apps/web/src/lib/paper.ts`), never stored. Tables: `paper_accounts`
  (kind=trader desk / kind=investor mirror) + `paper_fills` (`source` is now
  `mock`|`alpaca`; mirror fills carry `originFillId`) + `paper_orders` (order
  lifecycle incl. pending limits). A mid-stream mirror is seeded `desk x ratio`
  (`apps/web/src/lib/paper-mirror.ts`). Compute:
  `apps/engine/engine/{marketdata/,paper/sim.py,paper/matching.py}`; surfaces under
  `apps/web/src/app/dashboard/paper/`; setup in `docs/alpaca-data-setup.md`.
  Post-license, per-investor execution moves to the Alpaca Broker API.
- Web design (2026-06-16, **app-wide monopo dark** — current): the WHOLE app now
  wears the landing's monopo register. Single-theme **DARK**, cool achromatic
  (#000 canvas, #FAFAFA ink, white hairlines), ONE **monochrome WHITE** accent —
  the Tresmares red is retired from chrome; **P&L stays true green/red** (the only
  colour). Implemented at the `.dark` token level in
  `apps/web/src/app/globals.css` (html ships `class="dark"`, theme toggle + light
  theme removed). `.display`/`.statement` lightened 500->400. Landing keeps the
  full cinematic motion (WebGL mercury, preloader, pinned act); product UI
  (dashboard/paper/admin/onboarding/forms) gets the type + black/white hairline
  framing only (restrained). **Read [`docs/design.md`](docs/design.md) "Current
  direction" before restyling.** The 2026-06-15 Tresmares-faithful note below is
  now historical.
- Web design system (2026-06-15, Tresmares-faithful): a deliberate close clone
  of **tresmarescapital.com** (the user's repeated reference), superseding the
  2026-06-14 "light editorial" pass which had the right bones but missed what
  made the reference distinctive. A **crisp pure-white canvas (#FFFFFF** — the
  warm-cream #F5F4F2 was corrected to the reference's true white on 2026-06-15
  after studying it in-browser) + soft near-black ink (#2B2B2B), cool #D5D5D5
  hairlines, and ONE **red accent** (`#E41613`, the exact Tresmares red — was the
  #E1140F approximation, was ember #FF5E1F) used SPARINGLY (primary CTA fill with
  white text, active/hover, focus ring, eyebrows, serif numerals, the morphing
  pillar shapes, the left-edge scroll dot); **full-bleed
  grayscale photography** (summit hero, ridge CTA, nature-macro pillar shapes —
  in `apps/web/public/landing/`); **a contrast serif (Fraunces) for big display
  numerals** (`.serif-num` / `font-serif`) alongside Switzer (display+body) and
  DM Mono (`.nums` small data); a much larger word-stack hero. The dark theme
  survives behind the toggle. **Motion uses framer-motion** (added) for the
  landing's scroll choreography over Lenis: hero parallax, scrubbed word
  statements, the signature **pinned morphing-blocks pillar act**
  (`components/landing/pillars-sequence.tsx`, desktop-only; offset red blocks +
  one macro photo via `mix-blend-multiply` on a `canvas-stage` gray, collapsing
  to a list on mobile), the scattered-anchor "reach" section
  (`landing/anchor-scatter.tsx`), and the left-edge red scroll dot
  (`landing/scroll-progress.tsx`); the older `motion/word-reveal.tsx`
  + `.word-reveal` CSS remain. Header is solid white, logomark + tracked wordmark
  + right-edge dark CTA block + mobile menu. **Still removed (do not reintroduce):** the WebGL
  capital field (`components/three/*`, `three`/R3F), cursor aura, `.edge-glow`,
  `.text-shine`. Product visuals are **real app screenshots**
  (`apps/web/public/shots/`) — still in the OLD ember/dark theme, regenerate in
  light+red. **Still banned:** multi-hue/rainbow gradients and decorative color
  washes; stock photos of people/teams/offices; em dashes in copy; load-bearing
  **fabricated social proof** (client logos, testimonials, invented stat cards) —
  pre-launch shows only honest live numbers. P&L stays true green/red, never the
  brand red (brand `#E41613` and danger `#D92D20` are deliberately separate
  tokens). **Read [`docs/design.md`](docs/design.md) before restyling any UI**;
  use token classes never raw hex, big numerals in `.serif-num`, small data in
  `.nums`, DEMO banner visible.

## Conventions to follow

**Money & decimals.** All trade quantities, prices, USD amounts use
`Decimal` (Python) or strings/numbers carefully (TS). Never `float` for
money. The hash chain depends on this.

**The hash chain is sacrosanct.** Reads only. Tampering or post-hoc
edits invalidates everything. Phase 5 Stress Lab reads the chain to
extract a "StrategyDNA" — it never writes to it.

**Demo data must be labeled.** Anything seeded carries
`is_demo_seed=True` and the UI renders a "DEMO" banner. We never
present synthetic performance as real.

**Pre-license guardrails.** New trader profiles start as `draft`; the
trader submits for review (`pending_verification`) and an admin approves
before marketplace discoverability. No money-moving APIs exist; if
the user asks for one, push back and surface the regulatory constraint.

**Two-service split.** Web owns DB writes. Engine is mostly stateless
compute (build chain, verify chain, mirror replay). Mutating engine
endpoints require the `ENGINE_SHARED_SECRET` header.

**No emojis in code or docs** unless the user explicitly asks. The
financial tone is deliberate.

**Environment loading.** Prisma and Next.js scripts use `dotenv-cli`
pointing at the root `.env`. The Python engine reads root `.env` via
`python-dotenv` in `engine/config.py`. If you add a new script that
needs `DATABASE_URL`, wrap it with `dotenv -e ../../.env --`.

**Alpaca backend.** `ALPACA_BACKEND=mock` is the dev default — works
without credentials, deterministic per account, realistic enough for
demos. Flip to `paper` only after the user has generated Alpaca paper
API keys (`docs/alpaca-setup.md` — no software to install; Alpaca is a
hosted REST API). `live` is reserved and never selected pre-license. Alpaca is
now **import-only**: the client only ever GETs (`/v2/account` + account
activities). It never places, amends, or cancels an order — paper desk orders are
simulated in-engine and priced from **Alpaca market data** (`PAPER_PRICE_SOURCE`,
default `mock`; see **Paper-trading** above + `docs/alpaca-data-setup.md`). No Broker
API pre-license.

**Plan lifecycle.** Every approved implementation plan is copied into
`plans/` in the repo (as `plans/<YYYY-MM-DD>-<slug>.md`) before coding
begins, so the in-flight intent lives with the code. When the plan is
fully implemented and verified, explicitly delete the plan file (the
`plans/` copy and any `~/.claude/plans` copy). `plans/` is transient
working state, not documentation; durable docs go in `docs/`.

## Dev workflow

```powershell
pnpm setup       # one-shot: copies .env, pushes schema, seeds demo traders
pnpm dev         # web (:3000) + engine (:8000)
pnpm lint        # engine Ruff + web ESLint
pnpm typecheck   # web + db + engine pyright
pnpm test        # agent-doc sync check + engine pytest + web node:test
pnpm agent-docs:sync   # copy CLAUDE.md to AGENTS.md byte-for-byte
pnpm seed:trader -- --rebuild   # re-seed demo traders
```

DB is local Postgres via Docker: `docker compose -f infra/docker-compose.yml up -d`.

Engine ports: `pnpm dev` binds the engine on :8000 and `.env.example` points
web at `http://localhost:8000`. If you change `ENGINE_PORT`, change
`ENGINE_URL` at the same time.

Admin login: any email matching `ADMIN_EMAIL` in `.env` auto-promotes to
`role=admin` on sign-in. Currently configured as `admin@tim.local`.

## What's next (high level — see roadmap.md for detail)

- **Phase 4**: YC application package + outreach. Real-trader onboarding,
  press kit, founder demo video. **This is the next active phase.**
- **Phase 5a**: Stress Lab (behavioral simulator + curated regime library).
  Specced in roadmap. Do not start without an explicit trigger.
- **Post-license**: Alpaca Broker API managed SMAs, performance fee
  collection, multi-broker.

## What to push back on if a user asks

- "Let's add an AI matchmaker to pick traders for investors." → No.
  Regulatory third-rail. See roadmap.md Phase 5 "Why this isn't applied
  to investor matching."
- "Let's auto-verify user-onboarded traders so they show up faster." →
  No. That's why the admin queue exists. The chain is verifiable
  immediately at `/verify/[slug]`; only marketplace *discoverability* is
  gated.
- "Let's mark demo data as real to make the demo look better." → Hard
  no. Trust is the whole product.
- "Let's add a money-moving endpoint just for testing." → No real money
  paths pre-license, period. Stub / simulation only.

## When to update these files

Update CLAUDE.md, then run `pnpm agent-docs:sync`, when:
- A new phase ships and changes "what's already built."
- A new convention becomes load-bearing (e.g. we switch ORMs).
- The roadmap shifts in a way that changes "what's next."

Don't update for routine code changes. These files are orientation, not
changelog. Never hand-edit `AGENTS.md` differently from `CLAUDE.md`;
`pnpm agent-docs:check` must keep them byte-for-byte identical.
