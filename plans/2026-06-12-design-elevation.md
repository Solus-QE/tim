# Design elevation pass: marketing surface + demo path

## Context

The obsidian experiential rebuild (2026-06-11) gave the site a strong foundation: warm obsidian canvas, one ember accent, a WebGL "capital field" that re-forms with scroll, GSAP/Lenis choreography, drafting-register motifs. The user wants to go all out on top of this foundation and make the site dramatically better while keeping it from reading as AI-generated. The user's history is load-bearing here: two prior directions were rejected as "AI generated"; this one survived because it is specific to the product (the field renders the literal mechanics, the register is measured-artifact, the data is honest). So the move is **more craft, not more effects**: one signature interaction tied to the product thesis, real data as texture, the secondary marketing page brought up to the landing's level, restrained polish on the demo-path pages, and the one glaring bug fixed (the committed screenshots are still the LIGHT theme app sitting on a dark site).

Approved scope: marketing pages (landing, how-it-works) full treatment + restrained craft pass on marketplace / trader profile / verify / leaderboard + dark screenshot regen. Dashboards/admin/auth untouched.

Hard constraints (CLAUDE.md / docs/design.md): no fabricated social proof, no em dashes in copy, no multi-hue gradients (light emission ember/cream only), P&L true green/red, no emojis, tokens only (no raw hex in components), demo data labeled DEMO, reduced-motion mounts no field/aura/Lenis, content never gated on JS.

**Step 0 (repo convention):** copy this plan to `plans/2026-06-12-design-elevation.md` before coding; delete it (and this file) when fully verified.

## Phase A: shared primitives

1. **Extract `IndexKicker`** from `apps/web/src/app/(marketing)/page.tsx:428-436` to `apps/web/src/components/ui/index-kicker.tsx` verbatim (server-safe). Update the four usages in page.tsx.
2. **New `--field-danger` token** in `apps/web/src/app/globals.css`, both theme blocks, alongside the existing `--field-*` triplets: light `217 45 32` (= `--danger` #D92D20), dark `244 117 106` (= #F4756A).
3. **Event contract** `apps/web/src/lib/field-events.ts`:
   - `CHAIN_TAMPER_EVENT = 'sisul:chain-tamper'`
   - `type ChainTamperDetail = { tampered: boolean; index: number; count: number }`
   - `dispatchChainTamper(detail)` -> window CustomEvent; no-op on server. Lives in `lib/` so the tamper demo never imports three.js-adjacent code. No listener mounted (reduced motion / no WebGL / other pages) = event degrades to nothing.

## Phase B: signature interaction — tamper demo fractures the WebGL chain

When the visitor forges the digit in the mechanism section's live SHA-256 demo, the field's chain formation visibly breaks at the same block: the link spanning the forged block severs, downstream nodes tint danger-red, dim, sag, and jitter; un-tamper restores. Verified against code: mechanism formation positions nodes at `s = i/(n-1)` in index order (`field-states.ts:82-84`), so index == chain position; demo has `TAMPER_INDEX = 1`, 4 trades.

1. **`components/landing/chain-tamper-demo.tsx`**: `useEffect` on `tampered` dispatches `dispatchChainTamper({ tampered, index: TAMPER_INDEX, count: TRADES.length })`; cleanup dispatches `{tampered: false, ...}` so navigation never strands the field fractured.
2. **`components/three/field-scene.tsx`**:
   - Fracture ref `{ target, current, at }`; window listener on `CHAIN_TAMPER_EVENT` sets `target = tampered ? 1 : 0`, `at = index / count` (0.25).
   - In `useFrame`: `current += (target - current) * min(1, dt * 2.5)`; `fractureAmt = current * w.mechanism` (the mechanism weight is the gate: scrolling away dissolves the fracture automatically).
   - Pass `fractureAmt`, `at` into `sim.step(...)` and `sim.links(...)`; set node uniforms `uFracture`/`uFractureAt`; `readTheme()` additionally reads `--field-danger` into `uDanger` on node + link materials.
   - `createField()`: static `aChainPos` attribute (`i/(count-1)`) on node geometry; pre-allocated `Float32Array(maxLinks * 2)` + dynamic `aBreak` attribute on link geometry, `needsUpdate` next to the existing alpha update. No per-frame allocations added.
3. **`components/three/field-sim.ts`**:
   - `step(dt, t, weights, pointer, fracture = 0, fractureAt = 0)`: guarded by `fracture > 1e-3`, for nodes with `s = i/(n-1) >= fractureAt`: sag the y spring target by `fracture * down * ext.h * 0.18` and add deterministic sine jitter (seeded, allocation-free).
   - `links(outPositions, outAlphas, outBreaks, maxLinks, linkDist, pointer, fracture = 0, fractureAt = 0)`: per-vertex `outBreaks = s >= fractureAt ? fracture : 0`; sever the spanning link: `if ((si < at) !== (sj < at)) a *= 1 - 0.9 * fracture`.
4. **`components/three/shaders.ts`**: LINK gets `aBreak`/`vBreak` + `uniform vec3 uDanger`, `col = mix(uColor, uDanger, vBreak)`, alpha `* (1 - 0.35 * vBreak)`. NODE gets `aChainPos`, `uFracture`, `uFractureAt`, `vBreak = uFracture * step(uFractureAt, aChainPos)`, `col = mix(col, uDanger, vBreak * 0.85)`, alpha `* (1 - 0.3 * vBreak)`. Branchless mixes; zero cost when uniform is 0. Works under both blend modes (additive dark / normal light).

## Phase C: how-it-works full experiential treatment

`apps/web/src/app/(marketing)/how-it-works/page.tsx` — already inside the marketing layout (field/Lenis/grain present). Copy stays as-is; structure and typography change.

- **data-scene mapping** (no new formation): header `hero`; section 01 (verify) `mechanism`; 02 (your account) `proof`; 03 (RIA) `product`; 04/05 no marker (product weight persists; avoids scroll-band overlap on short sections); CTA `cta`.
- Header: `.rise`-staggered kicker, `SplitReveal` h1 at `clamp(2.6rem,5.5vw,4.4rem)`, lede, right-aligned mono drafting annotation (like the landing hero's `sha256(trade + prev)` block), `.ruler` below. No background so the field reads through.
- `Section`: drafting register — `.nums` index + `rule-draw` dash + kicker (shared `IndexKicker` pattern), display h2, `<Reveal stagger>` + `data-rv`/`--rv-d` on heading and paragraphs (below the fold, so Reveal's fail-safe applies). Padding up to `py-14 md:py-20` (also protects the ~46vh scroll-trigger bands).
- Inline mockups from `components/landing/mockups.tsx`: section 01 gets `ProductWindow label="verify · chain"` + `MiniChain` + `CornerTicks` (ticks on a `relative group` wrapper OUTSIDE the window's `overflow-hidden`); section 04 gets `ProductWindow label="fees · profit-share"` + `MiniFeeBar`.
- CTA card upgraded to the landing waitlist treatment: `glass edge-glow group relative` + `CornerTicks`, inside the `data-scene="cta"` section.

## Phase D: landing craft upgrades

1. **Chain ticker loader** in `apps/web/src/lib/traders.ts`: `loadChainTicker(limit = 6)` -> `prisma.verificationAnchor.findMany` ordered by `anchoredAt` desc, including trader `displayName/publicSlug/isDemoSeed`. Schema confirmed: `VerificationAnchor.rootHash/anchoredAt/confirmed/tradeRangeEnd` (`packages/db/prisma/schema.prisma:203-222`). Honest DB data; engine not needed.
2. **`components/landing/chain-ticker.tsx`** (server component): thin `border-y border-line` strip, NO background (field reads through), `.nums text-[11px] text-ink-subtle`, entries like `root 3f9a…e71 · anchored 2026-06-08 · #1,284 · demo-quantflow`, `text-warn` DEMO tag on seeded rows, `null` when no anchors (never an empty/fake strip). **Static strip with `overflow-x-auto`, not a marquee** (reduced-motion-clean, honest-data-as-texture). Reuse `shortHash` from `lib/utils`. Middots, never em dashes.
3. **`(marketing)/page.tsx`**: `Promise.all([loadPlatformStats(), loadChainTicker()])`; render the ticker between hero and mechanism sections. Hero `BrowserShot`: convert to `next/image` with static import of `public/shots/profile.png` (intrinsic dims, zero CLS, picks up new dims after recapture) + `priority` — it is the likely LCP element and currently `loading="lazy"` (a real LCP penalty); keep plain `<img>` in the carousel. Section 6 kicker becomes `IndexKicker index="05"` so chapter numbering doesn't silently stop (final CTA keeps its plain "Next" kicker as a coda). Sync `BrowserShot url` label to the actually-captured slug after Phase G.
4. **OG images deepened to #0E0D0C** (sanctioned by docs/design.md): `apps/web/src/app/opengraph-image.tsx:20` and `apps/web/src/app/t/[slug]/opengraph-image.tsx:33,69,131` (`#151414` -> `#0E0D0C`).

## Phase E: demo-path craft pass (restrained — data pages stay calm)

Verified: these routes live outside `(marketing)`; no field/Lenis/aura mounts there, nothing to disable. Note: `components/reveal.tsx` is inert for elements already in-viewport at mount, so above-fold headers use the `.rise` entrance (the landing hero's pattern), NOT `Reveal`.

- **`app/marketplace/page.tsx`** (header ~79-97): `.rise` stagger on kicker/h1/lede; right-aligned mono annotation (`hidden md:block`): `every row re-derived from the chain` / `sort and filters live in the URL`; `.ruler` at the header's bottom. Toolbar/rows unchanged.
- **`app/t/[slug]/page.tsx`** (header ~151-223): one mono annotation line from data already on the page: `chain {shortHash(anchor.rootHash)} · anchored {date} · {tradeCount} trades` (omit when `anchor` null); `.ruler` between title block and KPI strip; KPI strip wrapped in `group relative` + `CornerTicks` (outside its `overflow-hidden`); `.rise` on kicker/h1.
- **`app/verify/[slug]/page.tsx`** (header ~38-52): kicker `Verification` + `.rise` h1 + `.ruler`; `ChainStatusCard` wrapped in `group relative` + `CornerTicks` (the measured-artifact frame on the proof surface).
- **`app/leaderboard/page.tsx`** (header ~40-48): `.rise` kicker/h1, `.ruler`, `CornerTicks` wrapper around the table card.
- No new motion below the headers.

## Phase F: verification

1. `pnpm lint && pnpm typecheck && pnpm test`.
2. Bring up DB (`docker compose -f infra/docker-compose.yml up -d`) + `pnpm dev`; engine health at `GET http://localhost:8765/health` (root `.env` sets both `ENGINE_PORT` and `ENGINE_URL` to 8765, so `pnpm dev` should bind correctly; only touch ports if health fails).
3. Manual via chrome-devtools MCP:
   - Landing: all five scene crossfades both directions; tamper toggle fractures the chain (sever at block 2, downstream red/dim/sag), un-tamper restores, scrolling away while tampered dissolves it (weight gate).
   - how-it-works: scene handoffs at header/01/02/03/CTA; watch for scroll-band overlap fighting (drop the 02 or 03 marker if crossfades fight); Reveal staggers fire.
   - Reduced motion (`--force-prefers-reduced-motion` relaunch): no canvas/aura/Lenis, all content visible, tamper demo still fully functional.
   - No-JS (disable via CDP): all content visible on landing + how-it-works.
   - Light theme toggle: field renders ink-on-light, fracture uses light `--field-danger`, ticker/annotations keep contrast.
   - `lighthouse_audit` on `/`: LCP improved or unregressed by the eager hero image.

## Phase G: screenshot regeneration (LAST, after all page polish)

1. DB up, `pnpm dev`, engine health check (above) — engine must be reachable or `/t/[slug]` + `/verify/[slug]` render their error branches and the shots are ruined.
2. `pnpm seed:trader -- --rebuild`.
3. chrome-devtools MCP: viewport 1600x1000, deviceScaleFactor 2; dark theme (default; `localStorage.removeItem('theme')`); per page wait for `document.fonts.ready` + network idle + chart draw-in.
4. Capture: `/t/demo-quantflow` -> `profile.png`; `/marketplace?q=demo` -> `marketplace.png`; `/leaderboard` -> `leaderboard.png`; `/t/demo-quantflow/stress` -> `stress.png`; `/verify/demo-quantflow` -> `verify.png`. Prefer element screenshot of `main` (drops the site chrome exactly, no post-crop); else crop ~200px @2x.
5. Overwrite `apps/web/public/shots/*.png`; reload landing; confirm hero + carousel show dark shots; sync `BrowserShot`/carousel `url` labels to the captured slugs (`sisul.app/t/demo-quantflow` etc.); re-verify the hero next/image after dimensions change.

## Critical files

- `apps/web/src/components/three/field-scene.tsx`, `field-sim.ts`, `shaders.ts` (fracture)
- `apps/web/src/components/landing/chain-tamper-demo.tsx` (event dispatch)
- `apps/web/src/lib/field-events.ts` (new), `apps/web/src/lib/traders.ts` (ticker loader)
- `apps/web/src/components/landing/chain-ticker.tsx` (new), `apps/web/src/components/ui/index-kicker.tsx` (new, extracted)
- `apps/web/src/app/(marketing)/page.tsx`, `(marketing)/how-it-works/page.tsx`
- `apps/web/src/app/marketplace/page.tsx`, `t/[slug]/page.tsx`, `verify/[slug]/page.tsx`, `leaderboard/page.tsx`
- `apps/web/src/app/globals.css` (one token), two `opengraph-image.tsx` files
- `apps/web/public/shots/*.png` (regenerated)

## Risks

- **how-it-works scroll-band overlap**: sections must stay taller than the ~46vh entrance band; mitigated by padding + skipping markers on 04/05; verified manually, with marker-dropping as the fallback.
- **Shader hot path**: all additions are branchless and gated by a uniform that is 0 outside tamper; negligible cost.
- **Ticker honesty**: renders nothing without anchors; DEMO tags on seeded rows; static (no marquee).
- **What this plan deliberately does NOT do**: no new sections, no testimonials/logos, no extra particle effects, no copy rewrite. The existing structure is good; craft and coherence are the upgrade.
