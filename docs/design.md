# Design system

The web app's visual language, rebuilt 2026-06-11 as the **obsidian
experiential system**, superseding the light-first cloudflare-reference
pass by explicit decision (the conflict was surfaced, the dark direction
was chosen knowingly). **Dark-first:** warm obsidian canvas, warm
near-white ink, cream emphasis, hairline-bordered raised cards, and ONE
ember accent (`#FF5E1F`) carrying pills, links, and every light-emission
effect. A code-built WebGL "capital field" runs behind the marketing
pages and re-forms with scroll to tell the product story. The light
theme survives behind the toggle, unchanged from the previous pass. The
mechanics live in `apps/web/tailwind.config.ts` and
`apps/web/src/app/globals.css`.

**Why this pass is different from the dark passes that were rejected:**
warm obsidian (never cool blue-black) continuous with the old dark inset
panels and OG images; a single ember accent instead of a neon palette;
the field renders the literal mechanics (verification chain, mirroring,
convergence of capital) rather than ambient particle soup; and the
measured-artifact drafting register (corner ticks, rulers, index
kickers, mono data) carries over intact.

**Still banned (the real anti-goals):** fabricated social proof (client
logos, testimonials, made-up stat cards) — we are pre-launch and show
only honest numbers; presenting synthetic/demo performance as real; em
dashes in user-facing copy; multi-hue or rainbow gradients. Gradients
exist ONLY as single-hue ember/cream light emission (glow shadows, the
edge-glow trace, the cursor aura) — never as decorative color washes.
P&L stays true green / true red, never brand-adjacent orange.

## Theming (dark-default, light behind the toggle)

Tokens are **CSS variables** in `globals.css`. The server ships
`<html class="dark">`; the no-flash inline script in `layout.tsx`
removes it only when `localStorage.theme === 'light'` (stored preference
wins; OS preference is not consulted). `:root,.light` holds the light
tokens, `.dark` the obsidian tokens; both classes re-scope the
variables, so a section can still opt into the opposite mode by carrying
the class. `ThemeToggle` flips via `lib/theme.ts` (whose SSR answer is
now `dark`).

The Tailwind config maps each token to `rgb(var(--token) /
<alpha-value>)` so `/opacity` modifiers work AND values flip per theme.
Translucent tokens (`line`, `line-strong`, `line-warm`, `dot`, glass)
are stored as whole color strings.

**Never hardcode hex in components.** Use the token classes. Raw color
lives only in `globals.css`, the two OG image files (`next/og` runs
outside the CSS pipeline), and the qualitative regime palette in
`stress-compare-chart.tsx`.

## Tokens

Obsidian (the default; light values unchanged from the previous pass):

- Text: `ink` (#F5F2EE warm near-white) / `ink-muted` (#B3ACA8) /
  `ink-subtle` (#8A847F). `cream` (#F0E3DE) is emphasis display text.
- Surfaces: `canvas` (#0E0D0C warm obsidian) / `canvas-alt` (#131211
  tint band) / `canvas-card` (#181716 — cards rise ABOVE the page) /
  **`canvas-deep`** (#090908 — inset panels and the footer sink BELOW
  the page, inverting the old light-page dark-panel trick). Panels over
  the field often use `bg-canvas-deep/90` so the simulation reads
  through faintly.
- Borders: `line` / `line-strong` / `line-warm` — cream hairlines at
  0.10 / 0.20 / 0.16 alpha. `--dot` matches.
- Accent: `brand` / `accent` — **ember #FF5E1F**, the one accent
  (~5:1 on canvas, AA-clean for text on dark). `accent-hover` #FF7038;
  pill text stays near-black on the fill. `cat-blue` (#4DB8FF) exists
  only as investor coding.
- Semantic: `success` #00BD7D / `danger` #F4756A / `warn` — P&L only.
- Experiential: `--glow-ember` / `--glow-ember-strong` (boxShadow
  `shadow-glow` / `shadow-glow-strong` — hairline ember ring + halo);
  `--glass-bg` (rgba(24,23,22,0.8) dark / rgba(255,255,255,0.78) light)
  + `--glass-line` for the `.glass` surface; `--field-node` /
  `--field-investor` / `--field-trader` / `--field-link` (+
  `--field-link-alpha`) — channel triplets the WebGL layer reads off
  `<html>` exactly the way InteractiveDots reads `--dot`.
- Motion scale (theme-stable): `--ease-out-expo`, `--ease-spring`,
  `--dur-fast/base/slow/scene`.

## Typography

Unchanged faces, larger register:

- **Display** (`.display`, **Schibsted Grotesk**): all headlines. The
  hero runs `clamp(2.9rem,7vw,6.1rem)`, leading 0.99, tracking −0.03em;
  section heads keep the previous clamps. Deliberately not Inter.
- **Sans** (**Instrument Sans**): body, UI, buttons. **Lede** (`.lede`)
  for sub-headlines.
- **Mono** (**DM Mono**, weights 300/400/500): numeric/tabular data via
  `.nums`, tickers, hashes. **Not** on headings.

Eyebrows: `.kicker` (neutral muted, uppercase, tracked); `.label` for
quiet structure. Display headlines on marketing pages reveal through
`SplitReveal` (below).

## The capital field (the experiential core)

A full-viewport R3F/three.js canvas mounted once in
`(marketing)/layout.tsx` behind all content (`z-0`; grain at `z-[1]`;
content scrolls above at `z-10`). All code-generated, no model assets.
Files in `apps/web/src/components/three/`:

- `capital-field.tsx` — gated loader: `next/dynamic` ssr:false, waits
  for idle, mounts nothing under reduced motion or without WebGL.
- `field-canvas.tsx` — the `<Canvas>`: `flat` (no tone mapping, exact
  token colors), adaptive DPR + node budget by `deviceMemory`/cores,
  `frameloop` paused when the tab is hidden.
- `field-states.ts` — five deterministic formations (mulberry32 seeds):
  `hero` dispersed bipartite cloud, `mechanism` single-file hash chain,
  `product` receded backdrop, `proof` two clusters + bridge arcs,
  `cta` counter-rotating confluence rings.
- `field-sim.ts` — spring-toward-blended-targets sim with sine-field
  drift, pointer gravity, and the spatial-hash link pass.
- `use-scroll-director.ts` — one scrubbed GSAP ScrollTrigger tween per
  `[data-scene]` section, crossfading the weight vector between
  formations as sections enter.
- `shaders.ts` — GLSL strings: soft-disc glow sprites (additive on
  dark, normal-blended ink on light), per-vertex-alpha links, ember
  flow streams with ghost trails.

Landing sections carry `data-scene="hero|mechanism|product|proof|cta"`.
Sections that should let the field show through carry **no background**;
opaque surfaces (cards, tint bands) occlude it on purpose, and deep
panels use `/90` fills to let it bleed. Marketing pages without scene
markers get the ambient hero formation.

## Motion

Infrastructure (`apps/web/src/components/motion/`):

- `motion-provider.tsx` — Lenis smooth scroll on the GSAP ticker,
  synced to ScrollTrigger; marketing layout only; never starts under
  reduced motion (`html.lenis` CSS override hands anchors to Lenis).
- `split-reveal.tsx` — masked line reveal for display headlines
  (SplitText after `document.fonts.ready`; server renders plain visible
  text, so SEO/no-JS/reduced-motion see real type).
- `magnetic.tsx` — CTA lean-toward-pointer (home measured on enter;
  fine pointers only). Primary CTAs only; it is a lean, not a chase.
- `cursor-aura.tsx` — ember glow trailing the pointer, swelling over
  `a, button, [data-cursor]`. The system cursor is NEVER hidden.
  Screen-blended, so it vanishes on light.
- `parallax.tsx` — scrubbed ±shift translation for floating artifacts
  (hero shot, carousel, pricing window). Keep it OUTSIDE CSS-animated
  transforms (`.float-slow`, `.rise`) so transforms compose.

CSS-side, the previous pass survives: `.rise` hero stagger, `<Reveal
stagger>` + `[data-rv]` choreography, `.rule-draw`, `AnimatedNumber`
count-ups, button press physics, `.card-hover`, `.nav-underline`,
`.shine-hover`. New utilities: **`.glass`** (translucent blurred
surface + `--glass-line` border; near-solid fallback without
backdrop-filter), **`.edge-glow`** (single-hue ember border trace on
hover/focus-within via an animated conic angle), **`.grain`** (static
SVG turbulence at 5% overlay, fixed layer between field and content).

**Reduced motion is a ladder, not a switch:** the field and aura never
mount, Lenis never starts, SplitReveal/Parallax/Magnetic stay inert,
and the global CSS override collapses keyframes — content is always
fully visible and native-scrolled.

**Fail-safe contract (load-bearing, inherited from the previous pass):**
nothing may hide content unless JavaScript is running, motion is
allowed, and the element is provably below the viewport. GSAP enhances;
it never gates visibility.

## Shape & structure

Radius scale, pills-for-actions, hairline cards, `.panel-inset`,
`.dot-grid`, `.ruler`, `CornerTicks`, index kickers, data-as-tables:
all unchanged from the previous pass. The header is transparent at top
and gains `.glass` once scrolled; dropdown panels are `.glass` cards.
The footer sinks to `bg-canvas-deep`.

## Charts, mockups & real screenshots

Hand-rolled SVG, colors from CSS variables, equity curves by
`success`/`danger` direction — unchanged. **The prominent landing
visuals are REAL screenshots of the app** (`apps/web/public/shots/`).
They must now be captured with the app in **dark theme** (set
`localStorage.theme = 'dark'` or rely on the default before capture):
seed demo data, run the app, capture with headless Chrome at
`--force-device-scale-factor=2`, crop the marketing chrome (~200px at
2x). Capture marketplace with `?q=demo`. The DEMO banner stays in the
shots on purpose. As of the rebuild the committed shots still show the
light app and need regeneration.

## Honesty guardrails (override everything aesthetic)

Pre-launch and pre-license. No client logo walls, no testimonials, no
invented stats; the stats are live DB counts. Keep the **DEMO** marker
on seeded surfaces and the pre-license strip visible. No em dashes in
user-facing copy. Trust is the product.

## OG images

The two `opengraph-image.tsx` files already use the warm-dark palette
(#151414 / #FAFAFA / #F0E3DE / #FF5E1F) and now match the site's
default register. They hardcode hex because `next/og` renders outside
the CSS pipeline; keep them in sync with the dark tokens (they may be
deepened to #0E0D0C at the next touch).

## Adding a surface

Reach for the existing primitives (`Button`, `Card`, `Input`,
`ProductWindow`, `.display`, `.lede`, `.nums`, `.kicker`, `.label`,
`.panel-inset`, `.glass`, `.dot-grid`, containers) and token classes. A
new page should need no new colors. Dark is the default; `.light` exists
only as the toggle theme, so test both. Light emission (glow, edge-glow,
aura) stays ember/cream; mono stays confined to data; white-on-orange
stays confined to pill buttons. New marketing sections that want the
field behind them carry no background and, if they join the scroll
story, a `data-scene` marker plus a formation in `field-states.ts`.

## Rollout status

Obsidian rebuild shipped 2026-06-11 across tokens, marketing layout
(field + grain + aura), hero, landing sections, header/footer. App
surfaces (dashboard, paper, admin, auth) inherit the dark-default
tokens and primitives; tighten surface-by-surface as touched.
`public/shots/` regeneration in dark theme is pending.
